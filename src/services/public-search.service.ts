import { ServiceUnavailableError, ValidationError } from "@/lib/api-error";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { fareRuleService } from "@/services/fare-rule.service";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { stationRepository } from "@/repositories/station.repository";
import { trainRepository } from "@/repositories/train.repository";
import { addDays, parseDateKey } from "@/utils/date-time";
import type {
  PublicScheduleSearchQuery,
  PublicStationListQuery,
} from "@/validations/public-search.schema";

type RouteDocument = NonNullable<Awaited<ReturnType<typeof routeRepository.findById>>>;
type RouteStop = RouteDocument["stops"][number];
type InventoryDocument = Awaited<
  ReturnType<typeof journeyInventoryRepository.findByScheduleIdsAndDate>
>[number];

interface RouteMatch {
  route: RouteDocument;
  fromStop: RouteStop;
  toStop: RouteStop;
}

export type PublicAvailabilityStatus =
  | "AVAILABLE"
  | "SOLD_OUT"
  | "CLOSED"
  | "NOT_AVAILABLE";

export interface PublicAvailability {
  /** Inventory is a whole-journey pool, not segment-specific. */
  scope: "WHOLE_JOURNEY";
  status: PublicAvailabilityStatus;
  totalSeats: number | null;
  availableSeats: number | null;
}

export interface PublicFareSummary {
  perPassenger: number;
  currency: string;
}

export interface PublicStationSummary {
  _id: string;
  code: string;
  name: string;
  district?: string;
  division?: string;
}

export interface PublicScheduleResult {
  scheduleId: string;
  train: {
    _id: string;
    name: string;
    code: string;
    trainType: string | null;
  };
  route: {
    _id: string;
    name: string;
    code: string | null;
  };
  journeyDate: string;
  from: {
    station: { _id: string; name: string; code: string };
    sequence: number;
    departureAt: string | null;
  };
  to: {
    station: { _id: string; name: string; code: string };
    sequence: number;
    arrivalAt: string | null;
  };
  durationMinutes: number | null;
  fare: PublicFareSummary | null;
  availability: PublicAvailability;
  scheduleStatus: string;
}

function atOffset(departureAt: Date, offset?: number | null): Date | null {
  if (typeof offset !== "number" || !Number.isFinite(offset)) return null;
  return new Date(departureAt.getTime() + offset * 60_000);
}

async function calculateFareSummary(input: {
  distanceKm: number;
  trainType?: string;
  fareMultiplier?: number;
}): Promise<PublicFareSummary | null> {
  try {
    const result = await fareRuleService.calculateFare({
      distanceKm: input.distanceKm,
      passengerCount: 1,
      trainType: input.trainType,
      fareMultiplier: input.fareMultiplier,
    });
    return { perPassenger: result.perPassenger, currency: result.currency };
  } catch (error) {
    // No active rule for this scope: report fare as unavailable, not zero.
    if (error instanceof ServiceUnavailableError) return null;
    throw error;
  }
}

function toAvailability(inventory?: InventoryDocument | null): PublicAvailability {
  if (!inventory) {
    return {
      scope: "WHOLE_JOURNEY",
      status: "NOT_AVAILABLE",
      totalSeats: null,
      availableSeats: null,
    };
  }

  const status: PublicAvailabilityStatus =
    inventory.status === "CLOSED"
      ? "CLOSED"
      : inventory.status === "SOLD_OUT" || inventory.availableSeats <= 0
        ? "SOLD_OUT"
        : "AVAILABLE";

  return {
    scope: "WHOLE_JOURNEY",
    status,
    totalSeats: inventory.totalSeats,
    availableSeats: inventory.availableSeats,
  };
}

export const publicSearchService = {
  async listStations(query: PublicStationListQuery) {
    const result = await stationRepository.listPublic(query);

    return {
      items: result.items.map(
        (station): PublicStationSummary => ({
          _id: String(station._id),
          code: station.code,
          name: station.name,
          district: station.district ?? undefined,
          division: station.division ?? undefined,
        }),
      ),
      meta: result.meta,
    };
  },

  async searchSchedules(query: PublicScheduleSearchQuery) {
    if (query.fromStationId === query.toStationId) {
      throw new ValidationError("From and To stations must be different");
    }

    const stations = await stationRepository.findByIds([
      query.fromStationId,
      query.toStationId,
    ]);
    const stationById = new Map(stations.map((station) => [String(station._id), station]));
    const fromStation = stationById.get(query.fromStationId);
    const toStation = stationById.get(query.toStationId);

    if (!fromStation || !toStation) {
      throw new ValidationError("One or more stations do not exist");
    }
    if (fromStation.isActive === false || toStation.isActive === false) {
      throw new ValidationError("One or more stations are not available");
    }

    const routes = await routeRepository.findByStationPair(
      query.fromStationId,
      query.toStationId,
    );

    const routeMatches = new Map<string, RouteMatch>();
    for (const route of routes) {
      const fromStop = route.stops.find(
        (stop) => String(stop.stationId) === query.fromStationId,
      );
      const toStop = route.stops.find(
        (stop) => String(stop.stationId) === query.toStationId,
      );
      if (!fromStop || !toStop || fromStop.sequence >= toStop.sequence) continue;
      routeMatches.set(String(route._id), { route, fromStop, toStop });
    }

    if (routeMatches.size === 0) {
      return emptyPaginatedResult<PublicScheduleResult>(query.page, query.limit);
    }

    const activeTrainIds = await trainRepository.findActiveIds();
    if (activeTrainIds.length === 0) {
      return emptyPaginatedResult<PublicScheduleResult>(query.page, query.limit);
    }

    const dayStart = parseDateKey(query.date);
    const dayEnd = addDays(dayStart, 1);

    const result = await scheduleRepository.listPublic({
      page: query.page,
      limit: query.limit,
      routeIds: [...routeMatches.keys()],
      trainIds: activeTrainIds,
      dayStart,
      dayEnd,
    });

    if (result.items.length === 0) {
      return { items: [] as PublicScheduleResult[], meta: result.meta };
    }

    const scheduleIds = result.items.map((schedule) => String(schedule._id));
    const [inventories, trains] = await Promise.all([
      journeyInventoryRepository.findByScheduleIdsAndDate(scheduleIds, dayStart),
      trainRepository.findByIds([
        ...new Set(result.items.map((schedule) => String(schedule.trainId))),
      ]),
    ]);
    const inventoryBySchedule = new Map(
      inventories.map((inventory) => [String(inventory.scheduleId), inventory]),
    );
    const trainById = new Map(trains.map((train) => [String(train._id), train]));

    const items = await Promise.all(
      result.items.map(async (schedule): Promise<PublicScheduleResult | null> => {
        const match = routeMatches.get(String(schedule.routeId));
        const train = trainById.get(String(schedule.trainId));
        if (!match || !train) return null;

        const fromDeparture = atOffset(
          schedule.departureAt,
          match.fromStop.departureOffsetMinutes,
        );
        const toArrival = atOffset(
          schedule.departureAt,
          match.toStop.arrivalOffsetMinutes,
        );
        const durationMinutes =
          fromDeparture && toArrival && toArrival.getTime() >= fromDeparture.getTime()
            ? Math.round((toArrival.getTime() - fromDeparture.getTime()) / 60_000)
            : null;

        const fare = await calculateFareSummary({
          distanceKm: Math.abs(match.toStop.distanceKm - match.fromStop.distanceKm),
          trainType: train.trainType,
          fareMultiplier: schedule.fareMultiplier,
        });

        return {
          scheduleId: String(schedule._id),
          train: {
            _id: String(train._id),
            name: train.name,
            code: train.code,
            trainType: train.trainType ?? null,
          },
          route: {
            _id: String(match.route._id),
            name: match.route.name,
            code: match.route.code ?? null,
          },
          journeyDate: query.date,
          from: {
            station: {
              _id: query.fromStationId,
              name: fromStation.name,
              code: fromStation.code,
            },
            sequence: match.fromStop.sequence,
            departureAt: fromDeparture?.toISOString() ?? null,
          },
          to: {
            station: {
              _id: query.toStationId,
              name: toStation.name,
              code: toStation.code,
            },
            sequence: match.toStop.sequence,
            arrivalAt: toArrival?.toISOString() ?? null,
          },
          durationMinutes,
          fare,
          availability: toAvailability(inventoryBySchedule.get(String(schedule._id))),
          scheduleStatus: schedule.status,
        };
      }),
    );

    return {
      items: items.filter((item): item is PublicScheduleResult => item !== null),
      meta: result.meta,
    };
  },
};

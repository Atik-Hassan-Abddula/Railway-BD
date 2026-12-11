import { NotFoundError, ServiceUnavailableError, ValidationError } from "@/lib/api-error";
import { emptyPaginatedResult } from "@/repositories/base.repository";
import { bookingRepository } from "@/repositories/booking.repository";
import { coachRepository } from "@/repositories/coach.repository";
import { seatRepository } from "@/repositories/seat.repository";
import { fareRuleService } from "@/services/fare-rule.service";
import { journeyInventoryRepository } from "@/repositories/journey-inventory.repository";
import { routeRepository } from "@/repositories/route.repository";
import { scheduleRepository } from "@/repositories/schedule.repository";
import { stationRepository } from "@/repositories/station.repository";
import { trainRepository } from "@/repositories/train.repository";
import { addDays, parseDateKey, toDateKey } from "@/utils/date-time";
import type {
  PublicCoachMap,
  PublicSeatStatus,
  PublicStopSummary,
  PublicTrainSchedule,
  PublicTrainScheduleDetails,
  PublicTrainScheduleStop,
} from "@/types/public-search.types";
import type {
  PublicScheduleSearchQuery,
  PublicSeatMapQuery,
  PublicStationListQuery,
  PublicTrainBoardQuery,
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

function sortedStops(stops: RouteDocument["stops"]): RouteStop[] {
  return [...stops].sort((a, b) => a.sequence - b.sequence);
}

function publicStation(station?: { _id: unknown; name: string; code: string } | null) {
  return station
    ? { _id: String(station._id), name: station.name, code: station.code }
    : { _id: "", name: "Unknown station", code: "-" };
}

function toStopSummary(
  stop: RouteStop,
  station: { _id: unknown; name: string; code: string } | undefined,
  departureAt: Date,
  kind: "departure" | "arrival",
): PublicStopSummary {
  const summary = publicStation(station);
  const departureOffset =
    stop.departureOffsetMinutes ?? stop.arrivalOffsetMinutes ?? undefined;
  const arrivalOffset = stop.arrivalOffsetMinutes ?? stop.departureOffsetMinutes ?? undefined;

  return {
    station: summary,
    sequence: stop.sequence,
    ...(kind === "departure"
      ? { departureAt: atOffset(departureAt, departureOffset)?.toISOString() ?? null }
      : { arrivalAt: atOffset(departureAt, arrivalOffset)?.toISOString() ?? null }),
  };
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

  /**
   * Public all-trains board starting at one Dhaka journey day. Stations and a
   * train name are optional filters; `upcoming` extends the same query beyond
   * that day for next-available fallback lists. No live position or invented
   * data is returned.
   */
  async listTrainSchedules(query: PublicTrainBoardQuery) {
    const dayStart = parseDateKey(query.date);
    const dayEnd = query.upcoming ? null : addDays(dayStart, 1);

    let routeIds: string[] | undefined;
    if (query.fromStationId && query.toStationId) {
      const stations = await stationRepository.findByIds([
        query.fromStationId,
        query.toStationId,
      ]);
      const fromStation = stations.find(
        (station) => String(station._id) === query.fromStationId,
      );
      const toStation = stations.find(
        (station) => String(station._id) === query.toStationId,
      );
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
      // The pair query checks presence only; keep routes where From actually
      // precedes To so pagination totals match the returned items.
      routeIds = routes
        .filter((route) => {
          const fromStop = route.stops.find(
            (stop) => String(stop.stationId) === query.fromStationId,
          );
          const toStop = route.stops.find(
            (stop) => String(stop.stationId) === query.toStationId,
          );
          return Boolean(fromStop && toStop && fromStop.sequence < toStop.sequence);
        })
        .map((route) => String(route._id));
      if (routeIds.length === 0) {
        return emptyPaginatedResult<PublicTrainSchedule>(query.page, query.limit);
      }
    }

    let trainIds = await trainRepository.findActiveIds();
    if (query.search) {
      const matching = await trainRepository.findIdsBySearch(query.search);
      trainIds = trainIds.filter((id) => matching.includes(id));
    }
    if (trainIds.length === 0) {
      return emptyPaginatedResult<PublicTrainSchedule>(query.page, query.limit);
    }

    const result = await scheduleRepository.listPublicBoard({
      page: query.page,
      limit: query.limit,
      routeIds,
      trainIds,
      dayStart,
      dayEnd,
    });

    if (result.items.length === 0) {
      return { items: [] as PublicTrainSchedule[], meta: result.meta };
    }

    // An upcoming board can span several journey dates, and inventory is keyed
    // by schedule + journey date, so group the batch lookups by actual date.
    const idsByJourneyDate = new Map<string, string[]>();
    for (const schedule of result.items) {
      const key = toDateKey(schedule.departureAt);
      const ids = idsByJourneyDate.get(key) ?? [];
      ids.push(String(schedule._id));
      idsByJourneyDate.set(key, ids);
    }

    const [trains, routes, inventories] = await Promise.all([
      trainRepository.findByIds([
        ...new Set(result.items.map((schedule) => String(schedule.trainId))),
      ]),
      routeRepository.findByIds([
        ...new Set(result.items.map((schedule) => String(schedule.routeId))),
      ]),
      (async () => {
        const grouped = await Promise.all(
          [...idsByJourneyDate.entries()].map(([journeyDateKey, ids]) =>
            journeyInventoryRepository.findByScheduleIdsAndDate(
              ids,
              parseDateKey(journeyDateKey),
            ),
          ),
        );
        return grouped.flat();
      })(),
    ]);

    const trainById = new Map(trains.map((train) => [String(train._id), train]));
    const routeById = new Map(routes.map((route) => [String(route._id), route]));
    const inventoryBySchedule = new Map(
      inventories.map((inventory) => [String(inventory.scheduleId), inventory]),
    );
    const stationIds = new Set<string>();
    for (const route of routes) {
      for (const stop of route.stops) stationIds.add(String(stop.stationId));
    }
    const stations = await stationRepository.findByIds([...stationIds]);
    const stationById = new Map(stations.map((station) => [String(station._id), station]));

    const items = await Promise.all(
      result.items.map(async (schedule): Promise<PublicTrainSchedule | null> => {
        const route = routeById.get(String(schedule.routeId));
        const train = trainById.get(String(schedule.trainId));
        if (!route || !train) return null;

        const stops = sortedStops(route.stops);
        if (stops.length < 2) return null;

        let fromStop = stops[0];
        let toStop = stops[stops.length - 1];
        if (query.fromStationId && query.toStationId) {
          fromStop =
            stops.find((stop) => String(stop.stationId) === query.fromStationId) ?? fromStop;
          toStop =
            stops.find((stop) => String(stop.stationId) === query.toStationId) ?? toStop;
          if (fromStop.sequence >= toStop.sequence) return null;
        }

        const origin = toStopSummary(
          fromStop,
          stationById.get(String(fromStop.stationId)),
          schedule.departureAt,
          "departure",
        );
        const destination = toStopSummary(
          toStop,
          stationById.get(String(toStop.stationId)),
          schedule.departureAt,
          "arrival",
        );
        const departureMs = origin.departureAt
          ? new Date(origin.departureAt).getTime()
          : null;
        const arrivalMs = destination.arrivalAt
          ? new Date(destination.arrivalAt).getTime()
          : null;
        const durationMinutes =
          departureMs !== null && arrivalMs !== null && arrivalMs >= departureMs
            ? Math.round((arrivalMs - departureMs) / 60_000)
            : null;

        const fare = await calculateFareSummary({
          distanceKm: Math.abs(toStop.distanceKm - fromStop.distanceKm),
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
            _id: String(route._id),
            name: route.name,
            code: route.code ?? null,
          },
          journeyDate: toDateKey(schedule.departureAt),
          departureAt: schedule.departureAt.toISOString(),
          arrivalAt: schedule.arrivalAt.toISOString(),
          origin,
          destination,
          stopsCount: stops.length,
          durationMinutes,
          fare,
          availability: toAvailability(inventoryBySchedule.get(String(schedule._id))),
          scheduleStatus: schedule.status,
        };
      }),
    );

    return {
      items: items.filter((item): item is PublicTrainSchedule => item !== null),
      meta: result.meta,
    };
  },

  /**
   * Public journey details plus a per-seat occupancy map. It exposes only
   * seat numbers/status - never passengers, bookings or payment data.
   */
  async getTrainScheduleDetails(
    scheduleId: string,
    query: PublicSeatMapQuery,
  ): Promise<PublicTrainScheduleDetails> {
    const schedule = await scheduleRepository.findById(scheduleId);
    if (!schedule) throw new NotFoundError("Schedule");

    const journeyDateKey = query.journeyDate ?? toDateKey(schedule.departureAt);
    if (journeyDateKey !== toDateKey(schedule.departureAt)) {
      throw new ValidationError("Journey date must match the schedule departure date");
    }
    if (Boolean(query.fromStationId) !== Boolean(query.toStationId)) {
      throw new ValidationError("Provide both stations or neither");
    }

    const [train, route, inventory] = await Promise.all([
      trainRepository.findById(String(schedule.trainId)),
      routeRepository.findById(String(schedule.routeId)),
      journeyInventoryRepository.findByScheduleAndDate(
        scheduleId,
        parseDateKey(journeyDateKey),
      ),
    ]);
    if (!train) throw new NotFoundError("Train");
    if (!route) throw new NotFoundError("Route");

    const stops = sortedStops(route.stops);
    if (stops.length < 2) throw new ValidationError("This route has no usable stops");

    const stations = await stationRepository.findByIds([
      ...new Set(stops.map((stop) => String(stop.stationId))),
    ]);
    const stationById = new Map(stations.map((station) => [String(station._id), station]));

    const publicStops: PublicTrainScheduleStop[] = stops.map((stop) => ({
      station: publicStation(stationById.get(String(stop.stationId))),
      sequence: stop.sequence,
      distanceKm: stop.distanceKm,
      arrivalAt:
        atOffset(schedule.departureAt, stop.arrivalOffsetMinutes)?.toISOString() ?? null,
      departureAt:
        atOffset(schedule.departureAt, stop.departureOffsetMinutes)?.toISOString() ?? null,
    }));

    let from = publicStops[0];
    let to = publicStops[publicStops.length - 1];
    if (query.fromStationId && query.toStationId) {
      const fromStop = stops.find(
        (stop) => String(stop.stationId) === query.fromStationId,
      );
      const toStop = stops.find((stop) => String(stop.stationId) === query.toStationId);
      if (!fromStop || !toStop) {
        throw new ValidationError("Boarding and destination stations must belong to this route");
      }
      if (toStop.sequence <= fromStop.sequence) {
        throw new ValidationError("Destination station must come after the boarding station");
      }
      from = publicStops.find((stop) => stop.sequence === fromStop.sequence) ?? from;
      to = publicStops.find((stop) => stop.sequence === toStop.sequence) ?? to;
    }

    const distanceKm = Math.abs(to.distanceKm - from.distanceKm);
    const coaches = await coachRepository.listByTrain(String(schedule.trainId));
    const seatsByCoach = await Promise.all(
      coaches.map((coach) => seatRepository.listByCoach(String(coach._id))),
    );

    const reservations = inventory
      ? await bookingRepository.listActiveSeatReservations(String(inventory._id))
      : [];
    const reservationBySeat = new Map(
      reservations.map((reservation) => [reservation.seatId, reservation.status]),
    );
    const canSell =
      Boolean(inventory) &&
      inventory?.status === "OPEN" &&
      (inventory?.availableSeats ?? 0) > 0;

    // Price every coach independently: two coaches of the same class may have
    // different Admin-configured base fares.
    const fareByCoachId = new Map<
      string,
      {
        farePerSeat: number | null;
        fareStatus: "AVAILABLE" | "UNAVAILABLE";
        fareSource: "COACH_BASE_FARE" | "FARE_RULE" | null;
      }
    >();

    for (const coach of coaches) {
      try {
        const fare = await fareRuleService.calculateFare({
          distanceKm,
          passengerCount: 1,
          trainType: train.trainType,
          coachType: coach.coachType,
          coachBaseFare: coach.baseFare ?? null,
          fareMultiplier: schedule.fareMultiplier,
        });
        fareByCoachId.set(String(coach._id), {
          farePerSeat: fare.perPassenger,
          fareStatus: "AVAILABLE",
          fareSource: fare.fareSource,
        });
      } catch (error) {
        if (error instanceof ServiceUnavailableError) {
          fareByCoachId.set(String(coach._id), {
            farePerSeat: null,
            fareStatus: "UNAVAILABLE",
            fareSource: null,
          });
        } else {
          throw error;
        }
      }
    }

    const coachMaps: PublicCoachMap[] = coaches.map((coach, index) => ({
      _id: String(coach._id),
      code: coach.code,
      coachType: coach.coachType,
      capacity: coach.capacity,
      seats: seatsByCoach[index].map((seat) => {
        const booked = reservationBySeat.get(String(seat._id));
        const status: PublicSeatStatus = booked
          ? booked === "CONFIRMED"
            ? "CONFIRMED"
            : "HELD"
          : canSell
            ? "AVAILABLE"
            : "UNAVAILABLE";
        return {
          _id: String(seat._id),
          seatNumber: seat.seatNumber,
          seatType: seat.seatType,
          status,
        };
      }),
      farePerSeat: fareByCoachId.get(String(coach._id))?.farePerSeat ?? null,
      fareStatus: fareByCoachId.get(String(coach._id))?.fareStatus ?? "UNAVAILABLE",
      fareSource: fareByCoachId.get(String(coach._id))?.fareSource ?? null,
    }));

    // Compatibility summary: never imply one class price when same-class
    // coaches differ or when any coach of that class is unpriced.
    const faresByCoachType: Record<string, number | null> = {};
    for (const coachType of new Set(coaches.map((coach) => coach.coachType))) {
      const values = coaches
        .filter((coach) => coach.coachType === coachType)
        .map((coach) => fareByCoachId.get(String(coach._id))?.farePerSeat ?? null);
      faresByCoachType[coachType] =
        values.length > 0 &&
        values.every((value) => value !== null) &&
        new Set(values).size === 1
          ? values[0]
          : null;
    }

    return {
      scheduleId: String(schedule._id),
      journeyDate: journeyDateKey,
      departureAt: schedule.departureAt.toISOString(),
      arrivalAt: schedule.arrivalAt.toISOString(),
      scheduleStatus: schedule.status,
      fareMultiplier: schedule.fareMultiplier ?? 1,
      train: {
        _id: String(train._id),
        name: train.name,
        code: train.code,
        trainType: train.trainType ?? null,
      },
      route: {
        _id: String(route._id),
        name: route.name,
        code: route.code ?? null,
        totalDistanceKm: route.totalDistanceKm ?? 0,
        stops: publicStops,
      },
      from,
      to,
      distanceKm,
      inventory: inventory
        ? {
            totalSeats: inventory.totalSeats,
            availableSeats: inventory.availableSeats,
            status: inventory.status ?? "OPEN",
          }
        : null,
      coaches: coachMaps,
      faresByCoachType,
    };
  },
};

"use client";

import { useEffect, useReducer, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors, type FieldErrors } from "@/lib/api-errors";
import type {
  InventoryAvailabilitySummary,
  InventoryGenerationResult,
  InventoryStatus,
  JourneyInventoryRecord,
} from "@/types/journey-inventory.types";
import type { RouteRecord } from "@/types/route.types";
import type { ScheduleRecord } from "@/types/schedule.types";
import type { TrainRecord } from "@/types/train.types";
import { buildRouteListPath } from "@/components/routes/route-utils";
import {
  buildScheduleListPath,
  formatScheduleDateTime,
} from "@/components/schedules/schedule-utils";
import {
  INVENTORY_STATUS_LABELS,
  INVENTORY_STATUS_OPTIONS,
  RESERVED_SEATS_EXPLANATION,
  buildAvailabilityPath,
  buildInventoryListPath,
  createLatestRequestGuard,
  formatJourneyDate,
  initialInventoryListState,
  inventoryEmptyMessage,
  inventoryErrorKind,
  inventoryListReducer,
  inventoryReservedSeats,
  journeyDateKeyFromIso,
  scheduleOptionLabel,
  type GenerationFormValues,
} from "@/components/inventory/inventory-utils";
import { InventoryAvailabilityPanel } from "@/components/inventory/inventory-availability";
import { InventoryGenerateForm } from "@/components/inventory/inventory-generate-form";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlusIcon, RouteIcon } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";

const PAGE_SIZE = 20;

interface Feedback {
  type: "success" | "info" | "error";
  message: string;
}

interface ReferenceData {
  schedules: ScheduleRecord[];
  trains: TrainRecord[];
  routes: RouteRecord[];
}

async function loadAllPages<T>(pathFor: (page: number) => string): Promise<T[]> {
  const first = await apiClient.get<T[]>(pathFor(1));
  const totalPages = first.meta?.totalPages ?? 1;
  if (totalPages <= 1) return first.data;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, index) =>
      apiClient.get<T[]>(pathFor(index + 2)),
    ),
  );

  return [...first.data, ...rest.flatMap((result) => result.data)];
}

function statusTone(status?: InventoryStatus): BadgeTone {
  switch (status) {
    case "OPEN":
      return "green";
    case "SOLD_OUT":
      return "amber";
    case "CLOSED":
      return "slate";
    default:
      return "slate";
  }
}

export interface InventoryManagementProps {
  /** INVENTORY_MANAGE; INVENTORY_READ is enforced by the server page. */
  canManage: boolean;
}

export function InventoryManagement({ canManage }: InventoryManagementProps) {
  const router = useRouter();

  const [listState, dispatchList] = useReducer(
    inventoryListReducer,
    initialInventoryListState,
  );
  const [page, setPage] = useState(1);
  const [scheduleFilter, setScheduleFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<InventoryStatus | "">("");
  const [reloadToken, setReloadToken] = useState(0);

  const [unauthorized, setUnauthorized] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  // Request identities: only the newest request may touch its view's state.
  // Lazy state keeps one stable guard instance per view across renders.
  const [listGuard] = useState(createLatestRequestGuard);
  const [availabilityGuard] = useState(createLatestRequestGuard);

  const [references, setReferences] = useState<ReferenceData>({
    schedules: [],
    trains: [],
    routes: [],
  });
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [referencesError, setReferencesError] = useState<string | null>(null);
  const [referencesToken, setReferencesToken] = useState(0);

  const [generateOpen, setGenerateOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateFieldErrors, setGenerateFieldErrors] = useState<FieldErrors>({});
  const [generationResult, setGenerationResult] =
    useState<InventoryGenerationResult | null>(null);

  const [availabilityTarget, setAvailabilityTarget] =
    useState<JourneyInventoryRecord | null>(null);
  const [availabilitySummary, setAvailabilitySummary] =
    useState<InventoryAvailabilitySummary | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);

  useEffect(() => {
    const request = listGuard.begin();

    apiClient
      .get<JourneyInventoryRecord[]>(
        buildInventoryListPath({
          page,
          limit: PAGE_SIZE,
          scheduleId: scheduleFilter || undefined,
          journeyDate: dateFilter || undefined,
          status: statusFilter || undefined,
        }),
      )
      .then((result) => {
        if (!listGuard.isCurrent(request)) return;
        dispatchList({ type: "success", records: result.data, meta: result.meta });
        setUnauthorized(false);
      })
      .catch((error: unknown) => {
        if (!listGuard.isCurrent(request)) return;
        const kind =
          error instanceof ApiClientError ? inventoryErrorKind(error.status) : "error";
        if (kind === "unauthorized") {
          router.push("/login");
          return;
        }
        if (kind === "forbidden") {
          setUnauthorized(true);
          dispatchList({
            type: "failure",
            message: "You do not have permission to view journey inventory.",
          });
          return;
        }
        dispatchList({
          type: "failure",
          message: error instanceof Error ? error.message : "Could not load inventory.",
        });
      });

    return () => {
      listGuard.invalidate();
    };
  }, [page, scheduleFilter, dateFilter, statusFilter, reloadToken, router, listGuard]);

  useEffect(() => {
    return () => availabilityGuard.invalidate();
  }, [availabilityGuard]);

  useEffect(() => {
    let ignore = false;

    async function loadReferences() {
      try {
        const [schedules, trains, routes] = await Promise.all([
          loadAllPages<ScheduleRecord>((page) =>
            buildScheduleListPath({ page, limit: 100 }),
          ),
          loadAllPages<TrainRecord>((page) => `/api/v1/trains?page=${page}&limit=100`),
          loadAllPages<RouteRecord>((page) => buildRouteListPath({ page, limit: 100 })),
        ]);

        if (ignore) return;
        setReferences({ schedules, trains, routes });
        setReferencesError(null);
      } catch (error) {
        if (ignore) return;
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        setReferencesError(
          error instanceof Error
            ? error.message
            : "Could not load schedules, trains and routes.",
        );
      } finally {
        if (!ignore) setReferencesLoading(false);
      }
    }

    void loadReferences();

    return () => {
      ignore = true;
    };
  }, [referencesToken, router]);

  function reload(resetPage = false) {
    dispatchList({ type: "request" });
    if (resetPage && page !== 1) {
      setPage(1);
    } else {
      setReloadToken((token) => token + 1);
    }
  }

  function reloadReferences() {
    setReferencesLoading(true);
    setReferencesToken((token) => token + 1);
  }

  function clearFilters() {
    if (!scheduleFilter && !dateFilter && !statusFilter) return;
    dispatchList({ type: "request" });
    setScheduleFilter("");
    setDateFilter("");
    setStatusFilter("");
    setPage(1);
  }

  function openGenerate() {
    setGenerationResult(null);
    setGenerateError(null);
    setGenerateFieldErrors({});
    setGenerateOpen(true);
  }

  function clearGenerationResult() {
    setGenerationResult(null);
    setGenerateError(null);
    setGenerateFieldErrors({});
  }

  function closeGenerate() {
    if (generating) return;
    setGenerateOpen(false);
    setGenerationResult(null);
    setGenerateError(null);
    setGenerateFieldErrors({});
  }

  async function handleGenerate(values: GenerationFormValues) {
    if (generating) return;

    setGenerating(true);
    setGenerateError(null);
    setGenerateFieldErrors({});
    setGenerationResult(null);

    try {
      const response = await apiClient.post<InventoryGenerationResult>(
        "/api/v1/journey-inventory/generate",
        values,
      );
      const result = response.data;
      setGenerationResult(result);

      if (result.created) {
        setFeedback({ type: "success", message: "Journey inventory created." });
        reload(true);
      } else {
        setFeedback({
          type: "info",
          message: "Journey inventory already existed - nothing was changed.",
        });
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // 403/409/422 messages come from the backend and are shown verbatim.
      setGenerateError(
        error instanceof Error ? error.message : "Could not generate inventory.",
      );
      if (error instanceof ApiClientError && error.status === 422) {
        setGenerateFieldErrors(getFieldErrors(error));
      }
    } finally {
      setGenerating(false);
    }
  }

  async function openAvailability(record: JourneyInventoryRecord) {
    const request = availabilityGuard.begin();
    setAvailabilityTarget(record);
    setAvailabilitySummary(null);
    setAvailabilityError(null);
    setAvailabilityLoading(false);

    const journeyDate = journeyDateKeyFromIso(record.journeyDate);
    if (!journeyDate) {
      setAvailabilityError("Journey date is unavailable for this inventory record.");
      return;
    }

    setAvailabilityLoading(true);
    try {
      const response = await apiClient.get<InventoryAvailabilitySummary>(
        buildAvailabilityPath({ scheduleId: record.scheduleId, journeyDate }),
      );
      if (!availabilityGuard.isCurrent(request)) return;
      setAvailabilitySummary(response.data);
    } catch (error) {
      if (!availabilityGuard.isCurrent(request)) return;
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      setAvailabilityError(
        error instanceof Error ? error.message : "Could not load availability.",
      );
    } finally {
      if (availabilityGuard.isCurrent(request)) setAvailabilityLoading(false);
    }
  }

  function closeAvailability() {
    availabilityGuard.invalidate();
    setAvailabilityTarget(null);
    setAvailabilitySummary(null);
    setAvailabilityError(null);
    setAvailabilityLoading(false);
  }

  const scheduleById = new Map(
    references.schedules.map((schedule) => [schedule._id, schedule]),
  );
  const trainById = new Map(references.trains.map((train) => [train._id, train]));
  const routeById = new Map(references.routes.map((route) => [route._id, route]));

  const scheduleOptions = references.schedules.map((schedule) => ({
    value: schedule._id,
    label: scheduleOptionLabel(
      schedule,
      trainById.get(schedule.trainId),
      routeById.get(schedule.routeId),
    ),
  }));

  const totalPages = listState.meta ? Math.max(listState.meta.totalPages, 1) : 1;
  const hasFilters = Boolean(scheduleFilter || dateFilter || statusFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Journey inventory</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate and inspect per-departure seat inventory.
          </p>
        </div>
        {canManage ? (
          <Button onClick={openGenerate}>
            <PlusIcon className="h-4 w-4" />
            Generate inventory
          </Button>
        ) : null}
      </div>

      {feedback ? (
        <Alert variant={feedback.type} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      ) : null}

      {unauthorized ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <h2 className="text-base font-semibold text-white">Access denied</h2>
          <p className="mt-1 text-sm text-slate-400">
            Your account does not have permission to view journey inventory.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="border-b border-white/10 px-4 py-3">
            <h2 className="text-sm font-semibold text-white">All inventory</h2>
            <p className="text-xs text-slate-500">
              {listState.meta
                ? `Showing ${listState.records.length} of ${listState.meta.total}`
                : "Per-departure seat pools"}
            </p>
          </div>

          <div className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-2 xl:grid-cols-4">
            <Select
              label="Schedule"
              name="scheduleFilter"
              value={scheduleFilter}
              onChange={(event) => {
                dispatchList({ type: "request" });
                setScheduleFilter(event.target.value);
                setPage(1);
              }}
              options={scheduleOptions}
              placeholder="All schedules"
            />
            <Input
              label="Journey date"
              name="journeyDateFilter"
              type="date"
              value={dateFilter}
              onChange={(event) => {
                dispatchList({ type: "request" });
                setDateFilter(event.target.value);
                setPage(1);
              }}
            />
            <Select
              label="Status"
              name="statusFilter"
              value={statusFilter}
              onChange={(event) => {
                dispatchList({ type: "request" });
                setStatusFilter(event.target.value as InventoryStatus | "");
                setPage(1);
              }}
              options={INVENTORY_STATUS_OPTIONS}
              placeholder="All statuses"
            />
            <div className="flex items-end">
              <Button
                variant="secondary"
                className="w-full"
                onClick={clearFilters}
                disabled={!hasFilters}
              >
                Clear filters
              </Button>
            </div>
          </div>

          {referencesError ? (
            <div className="flex flex-col gap-2 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center">
              <Alert variant="error" className="flex-1">
                {referencesError}
              </Alert>
              <Button variant="secondary" size="sm" onClick={reloadReferences}>
                Retry
              </Button>
            </div>
          ) : null}

          {listState.error ? (
            <div className="space-y-3 p-4">
              <Alert variant="error">{listState.error}</Alert>
              <Button variant="secondary" size="sm" onClick={() => reload()}>
                Try again
              </Button>
            </div>
          ) : null}

          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Train / schedule</TableHeaderCell>
                <TableHeaderCell>Journey date</TableHeaderCell>
                <TableHeaderCell>Total</TableHeaderCell>
                <TableHeaderCell>Available</TableHeaderCell>
                <TableHeaderCell>Reserved</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {listState.loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-400">
                    Loading inventory…
                  </TableCell>
                </TableRow>
              ) : listState.records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-400">
                    {listState.error ? "Inventory could not be loaded." : inventoryEmptyMessage(hasFilters)}
                  </TableCell>
                </TableRow>
              ) : (
                listState.records.map((record) => {
                  const schedule = scheduleById.get(record.scheduleId);
                  const train = schedule ? trainById.get(schedule.trainId) : undefined;
                  const route = schedule ? routeById.get(schedule.routeId) : undefined;

                  return (
                    <TableRow key={record._id}>
                      <TableCell>
                        <div className="font-medium text-white">
                          {train?.name ?? "Unknown train"}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {schedule
                            ? `${route?.name ?? "Route"} · ${formatScheduleDateTime(schedule.departureAt)}`
                            : `Schedule ${record.scheduleId.slice(-6)}`}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatJourneyDate(record.journeyDate)}
                      </TableCell>
                      <TableCell>{record.totalSeats}</TableCell>
                      <TableCell>{record.availableSeats}</TableCell>
                      <TableCell title={RESERVED_SEATS_EXPLANATION}>
                        {inventoryReservedSeats(record)}
                      </TableCell>
                      <TableCell>
                        <Badge tone={statusTone(record.status)}>
                          {INVENTORY_STATUS_LABELS[record.status ?? "OPEN"]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void openAvailability(record)}
                          aria-label={`Check availability for schedule ${record.scheduleId}`}
                        >
                          <RouteIcon className="h-4 w-4" />
                          Availability
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <div className="border-t border-white/10 px-4 py-2 text-xs text-slate-500">
            Reserved seats include HELD and CONFIRMED reservations, not confirmed
            bookings only.
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Page {listState.meta?.page ?? page} of {totalPages}
              {listState.meta
                ? ` · ${listState.meta.total} record${listState.meta.total === 1 ? "" : "s"}`
                : ""}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={listState.loading || page <= 1}
                onClick={() => {
                  dispatchList({ type: "request" });
                  setPage((current) => Math.max(1, current - 1));
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={listState.loading || !listState.meta || page >= listState.meta.totalPages}
                onClick={() => {
                  dispatchList({ type: "request" });
                  setPage((current) => current + 1);
                }}
              >
                Next
              </Button>
            </div>
          </div>
        </section>
      )}

      <Modal
        open={generateOpen}
        onClose={closeGenerate}
        title="Generate journey inventory"
        description="Creates inventory for one schedule departure. Existing inventory is never reset or regenerated."
      >
        <InventoryGenerateForm
          schedules={references.schedules}
          trains={references.trains}
          routes={references.routes}
          referencesLoading={referencesLoading}
          referencesError={referencesError}
          generating={generating}
          result={generationResult}
          error={generateError}
          fieldErrors={generateFieldErrors}
          onSubmit={handleGenerate}
          onCancel={closeGenerate}
          onClearResult={clearGenerationResult}
        />
      </Modal>

      <Modal
        open={availabilityTarget !== null}
        onClose={closeAvailability}
        title="Availability summary"
        description={
          availabilityTarget ? `Schedule ${availabilityTarget.scheduleId}` : undefined
        }
        footer={
          <div className="flex justify-end">
            <Button variant="secondary" onClick={closeAvailability}>
              Close
            </Button>
          </div>
        }
      >
        <InventoryAvailabilityPanel
          summary={availabilitySummary}
          loading={availabilityLoading}
          error={availabilityError}
        />
      </Modal>
    </div>
  );
}

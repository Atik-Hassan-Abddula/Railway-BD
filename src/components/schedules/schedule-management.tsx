"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors, type FieldErrors } from "@/lib/api-errors";
import type { ApiMeta } from "@/types/api.types";
import type { RouteRecord } from "@/types/route.types";
import type {
  ScheduleMutationInput,
  ScheduleRecord,
  ScheduleStatus,
} from "@/types/schedule.types";
import type { StationRecord } from "@/types/station.types";
import type { TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/ui/icons";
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
import { ScheduleForm } from "@/components/schedules/schedule-form";
import {
  SCHEDULE_STATUS_LABELS,
  SCHEDULE_STATUS_OPTIONS,
  buildScheduleListPath,
  formatScheduleDateTime,
} from "@/components/schedules/schedule-utils";
import { buildRouteListPath } from "@/components/routes/route-utils";
import { buildStationListPath } from "@/components/stations/station-utils";

const PAGE_SIZE = 20;

interface Feedback {
  type: "success" | "error";
  message: string;
}

interface ReferenceData {
  trains: TrainRecord[];
  routes: RouteRecord[];
  stations: StationRecord[];
}

/** Reads every page of a paginated reference list (100 rows per request). */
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

function statusTone(status: ScheduleStatus): BadgeTone {
  switch (status) {
    case "SCHEDULED":
      return "green";
    case "DELAYED":
      return "amber";
    case "CANCELLED":
      return "red";
    case "COMPLETED":
      return "slate";
    default:
      return "slate";
  }
}

export function ScheduleManagement() {
  const router = useRouter();

  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [page, setPage] = useState(1);
  const [trainFilter, setTrainFilter] = useState("");
  const [routeFilter, setRouteFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<ScheduleStatus | "">("");
  const [dateFilter, setDateFilter] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [references, setReferences] = useState<ReferenceData>({
    trains: [],
    routes: [],
    stations: [],
  });
  const [referencesLoading, setReferencesLoading] = useState(true);
  const [referencesError, setReferencesError] = useState<string | null>(null);
  const [referencesToken, setReferencesToken] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduleRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [deleting, setDeleting] = useState<ScheduleRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<ScheduleRecord[]>(
        buildScheduleListPath({
          page,
          limit: PAGE_SIZE,
          trainId: trainFilter || undefined,
          routeId: routeFilter || undefined,
          status: statusFilter || undefined,
          date: dateFilter || undefined,
        }),
      )
      .then((result) => {
        if (ignore) return;
        setSchedules(result.data);
        setMeta(result.meta);
        setLoadError(null);
        setUnauthorized(false);
      })
      .catch((error: unknown) => {
        if (ignore) return;
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        if (error instanceof ApiClientError && error.status === 403) {
          setUnauthorized(true);
          setSchedules([]);
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Could not load schedules.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, trainFilter, routeFilter, statusFilter, dateFilter, reloadToken, router]);

  useEffect(() => {
    let ignore = false;

    async function loadReferences() {
      try {
        const [trains, routes, stations] = await Promise.all([
          loadAllPages<TrainRecord>((page) => `/api/v1/trains?page=${page}&limit=100`),
          loadAllPages<RouteRecord>((page) => buildRouteListPath({ page, limit: 100 })),
          loadAllPages<StationRecord>((page) => buildStationListPath({ page, limit: 100 })),
        ]);

        if (ignore) return;
        setReferences({ trains, routes, stations });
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
            : "Could not load trains, routes and stations.",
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
    setLoading(true);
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
    if (!trainFilter && !routeFilter && !statusFilter && !dateFilter) return;
    setLoading(true);
    setTrainFilter("");
    setRouteFilter("");
    setStatusFilter("");
    setDateFilter("");
    setPage(1);
  }

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(schedule: ScheduleRecord) {
    setEditing(schedule);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    if (submitting) return;
    setFormOpen(false);
    setEditing(null);
    setFormError(null);
    setFieldErrors({});
  }

  async function handleSubmit(payload: ScheduleMutationInput) {
    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      if (editing) {
        await apiClient.patch<ScheduleRecord>(
          `/api/v1/schedules?id=${encodeURIComponent(editing._id)}`,
          payload,
        );
        setFeedback({ type: "success", message: "Schedule updated." });
        setFormOpen(false);
        setEditing(null);
        reload();
      } else {
        await apiClient.post<ScheduleRecord>("/api/v1/schedules", payload);
        setFeedback({ type: "success", message: "Schedule created." });
        setFormOpen(false);
        reload(true);
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // 403/409 messages come from the backend and are shown verbatim.
      setFormError(error instanceof Error ? error.message : "Could not save the schedule.");
      if (error instanceof ApiClientError && error.status === 422) {
        setFieldErrors(getFieldErrors(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openDelete(schedule: ScheduleRecord) {
    setDeleting(schedule);
    setDeleteError(null);
  }

  function closeDelete() {
    if (deleteLoading) return;
    setDeleting(null);
    setDeleteError(null);
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteLoading(true);
    setDeleteError(null);

    try {
      await apiClient.delete(`/api/v1/schedules?id=${encodeURIComponent(deleting._id)}`);
      setFeedback({ type: "success", message: "Schedule deleted." });
      setDeleting(null);
      if (schedules.length === 1 && page > 1) {
        setLoading(true);
        setPage((current) => current - 1);
      } else {
        reload();
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // Keeps 409 referential-integrity messages visible in the dialog.
      setDeleteError(error instanceof Error ? error.message : "Could not delete the schedule.");
    } finally {
      setDeleteLoading(false);
    }
  }

  const trainById = new Map(references.trains.map((train) => [train._id, train]));
  const routeById = new Map(references.routes.map((route) => [route._id, route]));
  const totalPages = meta ? Math.max(meta.totalPages, 1) : 1;
  const hasFilters = Boolean(trainFilter || routeFilter || statusFilter || dateFilter);
  const deletingTrain = deleting ? trainById.get(deleting.trainId) : undefined;

  const trainFilterOptions = references.trains.map((train) => ({
    value: train._id,
    label: `${train.name} (${train.code})`,
  }));
  const routeFilterOptions = references.routes.map((route) => ({
    value: route._id,
    label: route.code ? `${route.name} (${route.code})` : route.name,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Schedules</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage train departures, routes, fares and service status.
          </p>
        </div>
        <Button onClick={openCreate}>
          <PlusIcon className="h-4 w-4" />
          New schedule
        </Button>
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
            Your account does not have permission to manage schedules.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="border-b border-white/10 px-4 py-3">
            <h2 className="text-sm font-semibold text-white">All schedules</h2>
            <p className="text-xs text-slate-500">
              {meta ? `Showing ${schedules.length} of ${meta.total}` : "Departure timetable"}
            </p>
          </div>

          <div className="grid gap-3 border-b border-white/10 px-4 py-3 sm:grid-cols-2 xl:grid-cols-5">
            <Select
              label="Train"
              name="trainFilter"
              value={trainFilter}
              onChange={(event) => {
                setLoading(true);
                setTrainFilter(event.target.value);
                setPage(1);
              }}
              options={trainFilterOptions}
              placeholder="All trains"
            />
            <Select
              label="Route"
              name="routeFilter"
              value={routeFilter}
              onChange={(event) => {
                setLoading(true);
                setRouteFilter(event.target.value);
                setPage(1);
              }}
              options={routeFilterOptions}
              placeholder="All routes"
            />
            <Select
              label="Status"
              name="statusFilter"
              value={statusFilter}
              onChange={(event) => {
                setLoading(true);
                setStatusFilter(event.target.value as ScheduleStatus | "");
                setPage(1);
              }}
              options={SCHEDULE_STATUS_OPTIONS}
              placeholder="All statuses"
            />
            <Input
              label="Departure date"
              name="dateFilter"
              type="date"
              value={dateFilter}
              onChange={(event) => {
                setLoading(true);
                setDateFilter(event.target.value);
                setPage(1);
              }}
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

          {loadError ? (
            <div className="space-y-3 p-4">
              <Alert variant="error">{loadError}</Alert>
              <Button variant="secondary" size="sm" onClick={() => reload()}>
                Try again
              </Button>
            </div>
          ) : null}

          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Train</TableHeaderCell>
                <TableHeaderCell>Route</TableHeaderCell>
                <TableHeaderCell>Departure</TableHeaderCell>
                <TableHeaderCell>Arrival</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Fare</TableHeaderCell>
                <TableHeaderCell>Active</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-400">
                    Loading schedules…
                  </TableCell>
                </TableRow>
              ) : schedules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="py-10 text-center text-slate-400">
                    {loadError
                      ? "Schedules could not be loaded."
                      : hasFilters
                        ? "No schedules match these filters."
                        : "No schedules have been added yet."}
                  </TableCell>
                </TableRow>
              ) : (
                schedules.map((schedule) => {
                  const train = trainById.get(schedule.trainId);
                  const route = routeById.get(schedule.routeId);
                  const status = schedule.status ?? "SCHEDULED";

                  return (
                    <TableRow key={schedule._id}>
                      <TableCell>
                        <div className="font-medium text-white">
                          {train?.name ?? `Train ${schedule.trainId.slice(-6)}`}
                        </div>
                        {train?.code ? (
                          <div className="mt-0.5 font-mono text-xs text-blue-300">
                            {train.code}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div>
                          {route?.name ?? `Route ${schedule.routeId.slice(-6)}`}
                        </div>
                        {route?.code ? (
                          <div className="mt-0.5 font-mono text-xs text-slate-500">
                            {route.code}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatScheduleDateTime(schedule.departureAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {formatScheduleDateTime(schedule.arrivalAt)}
                      </TableCell>
                      <TableCell>
                        <Badge tone={statusTone(status)}>
                          {SCHEDULE_STATUS_LABELS[status]}
                        </Badge>
                      </TableCell>
                      <TableCell>{schedule.fareMultiplier ?? 1}×</TableCell>
                      <TableCell>
                        <Badge tone={schedule.isActive === false ? "slate" : "green"}>
                          {schedule.isActive === false ? "Inactive" : "Active"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(schedule)}
                            aria-label={`Edit schedule for ${train?.name ?? schedule.trainId}`}
                          >
                            <PencilIcon className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-400 hover:text-red-300"
                            onClick={() => openDelete(schedule)}
                            aria-label={`Delete schedule for ${train?.name ?? schedule.trainId}`}
                          >
                            <TrashIcon className="h-4 w-4" />
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Page {meta?.page ?? page} of {totalPages}
              {meta ? ` · ${meta.total} schedule${meta.total === 1 ? "" : "s"}` : ""}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={loading || page <= 1}
                onClick={() => {
                  setLoading(true);
                  setPage((current) => Math.max(1, current - 1));
                }}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={loading || !meta || page >= meta.totalPages}
                onClick={() => {
                  setLoading(true);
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
        open={formOpen}
        onClose={closeForm}
        size="lg"
        title={editing ? "Edit schedule" : "New schedule"}
        description={
          editing
            ? "Update this departure. Train, route and departure changes are blocked once bookings or inventory exist."
            : "Create a departure from an existing train and route."
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="schedule-form" loading={submitting}>
              {editing ? "Save changes" : "Create schedule"}
            </Button>
          </div>
        }
      >
        <ScheduleForm
          key={editing?._id ?? "new"}
          initial={editing}
          trains={references.trains}
          routes={references.routes}
          stations={references.stations}
          referencesLoading={referencesLoading}
          referencesError={referencesError}
          submitting={submitting}
          error={formError}
          fieldErrors={fieldErrors}
          onSubmit={handleSubmit}
        />
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete schedule"
        description={
          <>
            Delete the schedule for{" "}
            <span className="font-medium text-white">
              {deletingTrain?.name ?? "this train"}
            </span>{" "}
            departing {formatScheduleDateTime(deleting?.departureAt)}? This cannot be
            undone and is only possible when no bookings or journey inventory reference
            it.
          </>
        }
        confirmLabel="Delete schedule"
        loading={deleteLoading}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={closeDelete}
      />
    </div>
  );
}

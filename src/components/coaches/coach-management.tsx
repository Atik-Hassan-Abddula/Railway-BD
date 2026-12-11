"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors, type FieldErrors } from "@/lib/api-errors";
import type { ApiMeta } from "@/types/api.types";
import type {
  CoachMutationInput,
  CoachRecord,
  CoachSeatGenerationResult,
  CoachSeatRow,
} from "@/types/coach.types";
import type { TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { PencilIcon, PlusIcon, TrashIcon } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from "@/components/ui/table";
import { CoachForm } from "@/components/coaches/coach-form";
import {
  buildCoachDetailsPath,
  buildCoachListPath,
  buildSeatCountPath,
  coachSeatSummary,
  coachTypeLabel,
} from "@/components/coaches/coach-utils";

const PAGE_SIZE = 10;

interface Feedback {
  type: "success" | "error";
  message: string;
}

export interface CoachManagementProps {
  coachTypes: string[];
  canManage: boolean;
  canGenerateSeats: boolean;
}

export function CoachManagement({
  coachTypes,
  canManage,
  canGenerateSeats,
}: CoachManagementProps) {
  const router = useRouter();

  const [coaches, setCoaches] = useState<CoachRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [seatCounts, setSeatCounts] = useState<Record<string, number | null>>({});

  const [trains, setTrains] = useState<TrainRecord[]>([]);
  const [trainsError, setTrainsError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CoachRecord | null>(null);
  const [formSeatCount, setFormSeatCount] = useState(0);
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formFieldErrors, setFormFieldErrors] = useState<FieldErrors>({});

  const [details, setDetails] = useState<CoachRecord | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsSeatCount, setDetailsSeatCount] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [generationResult, setGenerationResult] =
    useState<CoachSeatGenerationResult | null>(null);
  const [generationError, setGenerationError] = useState<string | null>(null);

  const [deleting, setDeleting] = useState<CoachRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<TrainRecord[]>("/api/v1/trains?limit=100")
      .then((result) => {
        if (ignore) return;
        setTrains(result.data);
        setTrainsError(null);
      })
      .catch((error: unknown) => {
        if (ignore) return;
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        setTrainsError(
          error instanceof Error ? error.message : "Could not load trains.",
        );
      });

    return () => {
      ignore = true;
    };
  }, [router]);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const result = await apiClient.get<CoachRecord[]>(
          buildCoachListPath({ page, limit: PAGE_SIZE }),
        );
        if (ignore) return;

        setCoaches(result.data);
        setMeta(result.meta);
        setLoadError(null);
        setUnauthorized(false);

        // No bulk seat-count endpoint exists, so each visible coach is
        // counted with one minimal paginated query.
        const counts = await Promise.all(
          result.data.map(async (coach) => {
            try {
              const seats = await apiClient.get<CoachSeatRow[]>(
                buildSeatCountPath(coach._id),
              );
              return [coach._id, seats.meta?.total ?? seats.data.length] as const;
            } catch {
              return [coach._id, null] as const;
            }
          }),
        );
        if (!ignore) setSeatCounts(Object.fromEntries(counts));
      } catch (error) {
        if (ignore) return;
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        if (error instanceof ApiClientError && error.status === 403) {
          setUnauthorized(true);
          return;
        }
        setLoadError(
          error instanceof Error ? error.message : "Could not load coaches.",
        );
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    void load();

    return () => {
      ignore = true;
    };
  }, [page, reloadToken, router]);

  function reloadCoaches(resetPage = false) {
    setLoading(true);
    if (resetPage && page !== 1) setPage(1);
    else setReloadToken((token) => token + 1);
  }

  function trainLabel(trainId: string): string {
    const train = trains.find((item) => item._id === trainId);
    return train ? `${train.name} (${train.code})` : "Train not in loaded list";
  }

  const detailsSeatSummary = details
    ? coachSeatSummary(details.capacity, detailsSeatCount)
    : null;

  function openCreate() {
    setEditing(null);
    setFormSeatCount(0);
    setFormError(null);
    setFormFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(coach: CoachRecord) {
    setEditing(coach);
    setFormSeatCount(seatCounts[coach._id] ?? 0);
    setFormError(null);
    setFormFieldErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    if (formSubmitting) return;
    setFormOpen(false);
    setEditing(null);
    setFormError(null);
    setFormFieldErrors({});
  }

  async function handleFormSubmit(input: CoachMutationInput) {
    setFormSubmitting(true);
    setFormError(null);
    setFormFieldErrors({});

    try {
      if (editing) {
        await apiClient.patch<CoachRecord>(
          `/api/v1/coaches?id=${encodeURIComponent(editing._id)}`,
          input,
        );
        setFeedback({ type: "success", message: `Coach "${input.code}" updated.` });
      } else {
        await apiClient.post<CoachRecord>("/api/v1/coaches", input);
        setFeedback({
          type: "success",
          message: `Coach "${input.code}" created with capacity ${input.capacity}. Open Details and use Generate Seats to create its seats.`,
        });
      }
      setFormOpen(false);
      setEditing(null);
      reloadCoaches();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      setFormError(error instanceof Error ? error.message : "Could not save the coach.");
      if (error instanceof ApiClientError && error.status === 422) {
        setFormFieldErrors(getFieldErrors(error));
      }
    } finally {
      setFormSubmitting(false);
    }
  }

  function openDetails(coach: CoachRecord) {
    setDetails(coach);
    setDetailsLoading(true);
    setDetailsError(null);
    setGenerationResult(null);
    setGenerationError(null);
    setDetailsSeatCount(seatCounts[coach._id] ?? null);

    apiClient
      .get<CoachRecord>(buildCoachDetailsPath(coach._id))
      .then((result) => {
        setDetails(result.data);
        setDetailsError(null);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        setDetailsError(
          error instanceof Error ? error.message : "Could not load coach details.",
        );
      })
      .finally(() => setDetailsLoading(false));

    apiClient
      .get<CoachSeatRow[]>(buildSeatCountPath(coach._id))
      .then((seats) => setDetailsSeatCount(seats.meta?.total ?? seats.data.length))
      .catch(() => undefined);
  }

  function closeDetails() {
    if (generating) return;
    setDetails(null);
    setDetailsError(null);
    setGenerationResult(null);
    setGenerationError(null);
  }

  async function generateSeats() {
    if (!details || generating) return;
    setGenerating(true);
    setGenerationError(null);
    setGenerationResult(null);

    try {
      const result = await apiClient.post<CoachSeatGenerationResult>(
        `/api/v1/coaches/${encodeURIComponent(details._id)}/seats/generate`,
        {},
      );
      setGenerationResult(result.data);

      const seats = await apiClient.get<CoachSeatRow[]>(
        buildSeatCountPath(details._id),
      );
      const total = seats.meta?.total ?? seats.data.length;
      setDetailsSeatCount(total);
      setSeatCounts((current) => ({ ...current, [details._id]: total }));
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      setGenerationError(
        error instanceof Error ? error.message : "Could not generate seats.",
      );
    } finally {
      setGenerating(false);
    }
  }

  function openDelete(coach: CoachRecord) {
    setDeleting(coach);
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
      await apiClient.delete(`/api/v1/coaches?id=${encodeURIComponent(deleting._id)}`);
      setFeedback({ type: "success", message: `Coach "${deleting.code}" deleted.` });
      setDeleting(null);
      setDetails(null);
      reloadCoaches();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      setDeleteError(
        error instanceof Error ? error.message : "Could not delete the coach.",
      );
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Coaches</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage coaches, seat capacity and seat generation for the rolling-stock
            fleet.
          </p>
        </div>
        {canManage ? (
          <Button onClick={openCreate}>
            <PlusIcon className="h-4 w-4" />
            New coach
          </Button>
        ) : null}
      </div>

      {!canManage ? (
        <Alert variant="info">
          Your role can view coaches but cannot create, edit or delete them.
        </Alert>
      ) : null}
      {trainsError ? <Alert variant="error">{trainsError}</Alert> : null}
      {feedback ? (
        <Alert variant={feedback.type} onDismiss={() => setFeedback(null)}>
          {feedback.message}
        </Alert>
      ) : null}

      {unauthorized ? (
        <section className="rounded-xl border border-red-500/20 bg-red-500/5 p-6">
          <h2 className="text-base font-semibold text-white">Access denied</h2>
          <p className="mt-1 text-sm text-slate-400">
            Your account does not have permission to view coaches.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="flex flex-col gap-1 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-white">Coach fleet</h2>
            <p className="text-xs text-slate-500">
              {meta ? `Showing ${coaches.length} of ${meta.total}` : "Rolling-stock coaches"}
            </p>
          </div>

          {loadError ? (
            <div className="space-y-3 p-4">
              <Alert variant="error">{loadError}</Alert>
              <Button variant="secondary" size="sm" onClick={() => reloadCoaches()}>
                Try again
              </Button>
            </div>
          ) : null}

          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Code</TableHeaderCell>
                <TableHeaderCell>Train</TableHeaderCell>
                <TableHeaderCell>Class</TableHeaderCell>
                <TableHeaderCell>Base fare</TableHeaderCell>
                <TableHeaderCell>Capacity</TableHeaderCell>
                <TableHeaderCell>Seats</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Order</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-slate-400">
                    Loading coaches…
                  </TableCell>
                </TableRow>
              ) : coaches.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="py-10 text-center text-slate-400">
                    {loadError
                      ? "Coaches could not be loaded."
                      : "No coaches have been configured yet."}
                  </TableCell>
                </TableRow>
              ) : (
                coaches.map((coach) => {
                  const count = seatCounts[coach._id];
                  const seatSummary =
                    count === undefined ? null : coachSeatSummary(coach.capacity, count);
                  return (
                    <TableRow key={coach._id}>
                      <TableCell className="font-mono text-xs text-blue-300">
                        {coach.code}
                      </TableCell>
                      <TableCell className="min-w-48">
                        <div className="font-medium text-white">
                          {trainLabel(coach.trainId)}
                        </div>
                      </TableCell>
                      <TableCell>{coachTypeLabel(coach.coachType)}</TableCell>
                      <TableCell>
                        {coach.baseFare !== undefined && coach.baseFare !== null ? (
                          <span className="font-medium text-white">BDT {coach.baseFare}</span>
                        ) : (
                          <span className="text-xs text-slate-500">Fare Rule</span>
                        )}
                      </TableCell>
                      <TableCell>{coach.capacity}</TableCell>
                      <TableCell>
                        {seatSummary === null ? (
                          <span className="text-slate-500">…</span>
                        ) : (
                          <div className="space-y-1">
                            <span
                              className={
                                seatSummary.overCapacity
                                  ? "font-medium text-amber-300"
                                  : seatSummary.complete
                                    ? "font-medium text-emerald-300"
                                    : "text-slate-300"
                              }
                            >
                              {seatSummary.label}
                            </span>
                            {seatSummary.needsGeneration && canGenerateSeats ? (
                              <button
                                type="button"
                                onClick={() => openDetails(coach)}
                                className="block text-[11px] font-medium text-blue-400 hover:text-blue-300"
                              >
                                Generate seats →
                              </button>
                            ) : null}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge tone={coach.isActive === false ? "slate" : "green"}>
                          {coach.isActive === false ? "Inactive" : "Active"}
                        </Badge>
                      </TableCell>
                      <TableCell>{coach.order ?? 0}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openDetails(coach)}
                            aria-label={`View details for coach ${coach.code}`}
                          >
                            Details
                          </Button>
                          {canManage ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(coach)}
                              aria-label={`Edit coach ${coach.code}`}
                            >
                              <PencilIcon className="h-4 w-4" />
                              Edit
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>

          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
              <p className="text-xs text-slate-500">
                Page {meta.page} of {meta.totalPages}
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
                  disabled={loading || page >= meta.totalPages}
                  onClick={() => {
                    setLoading(true);
                    setPage((current) => current + 1);
                  }}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </section>
      )}

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Edit coach" : "New coach"}
        description={
          editing
            ? `Update coach ${editing.code}.`
            : "Add a coach to an existing train."
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm} disabled={formSubmitting}>
              Cancel
            </Button>
            <Button type="submit" form="coach-form" loading={formSubmitting}>
              {editing ? "Save changes" : "Create coach"}
            </Button>
          </div>
        }
      >
        <CoachForm
          key={editing?._id ?? "new"}
          initial={editing}
          trains={trains}
          coachTypes={coachTypes}
          seatCount={formSeatCount}
          submitting={formSubmitting}
          error={formError}
          fieldErrors={formFieldErrors}
          onSubmit={handleFormSubmit}
        />
      </Modal>

      <Modal
        open={details !== null}
        onClose={closeDetails}
        title="Coach details"
        description={details ? `${details.code} · ${trainLabel(details.trainId)}` : undefined}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {canManage && details ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => openDelete(details)}
                  disabled={generating}
                >
                  <TrashIcon className="h-4 w-4" />
                  Delete coach
                </Button>
              ) : null}
            </div>
            <Button variant="secondary" onClick={closeDetails} disabled={generating}>
              Close
            </Button>
          </div>
        }
      >
        {detailsLoading ? (
          <p className="py-6 text-center text-sm text-slate-400">
            Loading coach details…
          </p>
        ) : detailsError ? (
          <Alert variant="error">{detailsError}</Alert>
        ) : details ? (
          <div className="space-y-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {[
                ["Coach code", details.code],
                ["Train", trainLabel(details.trainId)],
                ["Class / type", coachTypeLabel(details.coachType)],
                [
                  "Base fare per seat",
                  details.baseFare !== undefined && details.baseFare !== null
                    ? `BDT ${details.baseFare}`
                    : "Uses Fare Rule",
                ],
                ["Seat capacity", String(details.capacity)],
                ["Generated seats", detailsSeatSummary?.label ?? "Unavailable"],
                ["Order", String(details.order ?? 0)],
                ["Status", details.isActive === false ? "Inactive" : "Active"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-lg border border-white/10 bg-slate-950/40 p-3"
                >
                  <dt className="text-xs text-slate-500">{label}</dt>
                  <dd className="mt-1 font-medium text-slate-200">{value}</dd>
                </div>
              ))}
            </dl>

            <section className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
              <h3 className="text-sm font-semibold text-white">Seat generation</h3>
              <p className="mt-1 text-xs text-slate-400">
                Generates the missing numbered seats up to the coach capacity.
                Existing seats are never overwritten or deleted.
              </p>
              {detailsSeatSummary?.needsGeneration ? (
                <p className="mt-1 text-xs font-medium text-amber-300">
                  {Math.max(
                    0,
                    details.capacity - (detailsSeatSummary.generated ?? 0),
                  )}{" "}
                  seat(s) still missing.
                </p>
              ) : null}

              {generationResult ? (
                <Alert variant="success" className="mt-3">
                  {generationResult.created} seat
                  {generationResult.created === 1 ? "" : "s"} created,{" "}
                  {generationResult.skipped} already present.
                </Alert>
              ) : null}
              {generationError ? (
                <Alert variant="error" className="mt-3">
                  {generationError}
                </Alert>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {canGenerateSeats ? (
                  <Button
                    size="sm"
                    loading={generating}
                    disabled={generating || Boolean(detailsSeatSummary?.complete)}
                    onClick={() => void generateSeats()}
                  >
                    Generate seats
                  </Button>
                ) : null}
                {detailsSeatSummary?.complete ? (
                  <span className="text-xs text-slate-500">
                    All configured seats already exist.
                  </span>
                ) : null}
              </div>
            </section>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete coach"
        description={
          <>
            Delete <span className="font-medium text-white">{deleting?.code}</span>?
            This cannot be undone and is only possible when the coach has no seats.
          </>
        }
        confirmLabel="Delete coach"
        loading={deleteLoading}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={closeDelete}
      />
    </div>
  );
}

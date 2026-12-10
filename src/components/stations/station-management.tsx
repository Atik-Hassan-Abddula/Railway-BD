"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors, type FieldErrors } from "@/lib/api-errors";
import type { ApiMeta } from "@/types/api.types";
import type { StationMutationInput, StationRecord } from "@/types/station.types";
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
import { StationForm } from "@/components/stations/station-form";
import {
  buildStationListPath,
  normalizeStationInput,
  type StationCapabilities,
} from "@/components/stations/station-utils";

const PAGE_SIZE = 20;

interface Feedback {
  type: "success" | "error";
  message: string;
}

export interface StationManagementProps {
  capabilities: StationCapabilities;
}

export function StationManagement({ capabilities }: StationManagementProps) {
  const router = useRouter();

  const [stations, setStations] = useState<StationRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<StationRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [deleting, setDeleting] = useState<StationRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<StationRecord[]>(
        buildStationListPath({ page, limit: PAGE_SIZE, search: search || undefined }),
      )
      .then((result) => {
        if (ignore) return;
        setStations(result.data);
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
          setStations([]);
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Could not load stations.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, reloadToken, router]);

  const reload = useCallback(
    (resetPage = false) => {
      setLoading(true);
      if (resetPage && page !== 1) {
        setPage(1);
      } else {
        setReloadToken((token) => token + 1);
      }
    },
    [page],
  );

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = searchDraft.trim();
    if (next === search && page === 1) {
      reload();
    } else {
      setLoading(true);
      setSearch(next);
      setPage(1);
    }
  }

  function clearSearch() {
    setSearchDraft("");
    if (!search && page === 1) return;
    setLoading(true);
    setSearch("");
    setPage(1);
  }

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(station: StationRecord) {
    setEditing(station);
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

  async function handleSubmit(input: StationMutationInput) {
    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    const payload = normalizeStationInput(input);

    try {
      if (editing) {
        await apiClient.patch<StationRecord>(
          `/api/v1/stations?id=${encodeURIComponent(editing._id)}`,
          payload,
        );
        setFeedback({ type: "success", message: `Station "${payload.code}" updated.` });
        setFormOpen(false);
        setEditing(null);
        reload();
      } else {
        await apiClient.post<StationRecord>("/api/v1/stations", payload);
        setFeedback({ type: "success", message: `Station "${payload.code}" created.` });
        setFormOpen(false);
        reload(true);
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // 403 and 409 messages come from the backend and are shown verbatim.
      setFormError(error instanceof Error ? error.message : "Could not save the station.");
      if (error instanceof ApiClientError && error.status === 422) {
        setFieldErrors(getFieldErrors(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openDelete(station: StationRecord) {
    setDeleting(station);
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
      await apiClient.delete(`/api/v1/stations?id=${encodeURIComponent(deleting._id)}`);
      setFeedback({ type: "success", message: `Station "${deleting.code}" deleted.` });
      setDeleting(null);
      if (stations.length === 1 && page > 1) {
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
      setDeleteError(error instanceof Error ? error.message : "Could not delete the station.");
    } finally {
      setDeleteLoading(false);
    }
  }

  const totalPages = meta ? Math.max(meta.totalPages, 1) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Stations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage the stations used by routes, schedules, bookings and staff.
          </p>
        </div>
        {capabilities.canCreate ? (
          <Button onClick={openCreate}>
            <PlusIcon className="h-4 w-4" />
            New station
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
            Your account does not have permission to manage stations.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="flex flex-col gap-3 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">All stations</h2>
              <p className="text-xs text-slate-500">
                {meta ? `Showing ${stations.length} of ${meta.total}` : "Station network"}
                {search ? ` matching "${search}"` : ""}
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex w-full gap-2 sm:w-auto" role="search">
              <label htmlFor="station-search" className="sr-only">
                Search stations
              </label>
              <input
                id="station-search"
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Search by name, code or district"
                className="h-9 w-full rounded-lg border border-white/10 bg-slate-950/60 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500/60 focus:outline-none focus:ring-2 focus:ring-blue-500/30 sm:w-64"
              />
              <Button type="submit" variant="secondary" size="sm" className="h-9">
                Search
              </Button>
              {search ? (
                <Button type="button" variant="ghost" size="sm" className="h-9" onClick={clearSearch}>
                  Clear
                </Button>
              ) : null}
            </form>
          </div>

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
                <TableHeaderCell>Code</TableHeaderCell>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>District</TableHeaderCell>
                <TableHeaderCell>Division</TableHeaderCell>
                <TableHeaderCell>Contact</TableHeaderCell>
                <TableHeaderCell>Active</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-400">
                    Loading stations…
                  </TableCell>
                </TableRow>
              ) : stations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-10 text-center text-slate-400">
                    {loadError
                      ? "Stations could not be loaded."
                      : search
                        ? "No stations match your search."
                        : "No stations have been added yet."}
                  </TableCell>
                </TableRow>
              ) : (
                stations.map((station) => (
                  <TableRow key={station._id}>
                    <TableCell className="font-mono text-xs text-blue-300">
                      {station.code}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-white">{station.name}</div>
                      {station.address ? (
                        <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {station.address}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>{station.district || "-"}</TableCell>
                    <TableCell>{station.division || "-"}</TableCell>
                    <TableCell>{station.contactPhone || "-"}</TableCell>
                    <TableCell>
                      <Badge tone={station.isActive === false ? "slate" : "green"}>
                        {station.isActive === false ? "Inactive" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {capabilities.canManage ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(station)}
                            aria-label={`Edit ${station.name}`}
                          >
                            <PencilIcon className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-400 hover:text-red-300"
                            onClick={() => openDelete(station)}
                            aria-label={`Delete ${station.name}`}
                          >
                            <TrashIcon className="h-4 w-4" />
                            Delete
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">View only</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-3 border-t border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              Page {meta?.page ?? page} of {totalPages}
              {meta ? ` · ${meta.total} station${meta.total === 1 ? "" : "s"}` : ""}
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
        title={editing ? "Edit station" : "New station"}
        description={
          editing
            ? `Update the details of ${editing.code}.`
            : "Add a station to the railway network."
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="station-form" loading={submitting}>
              {editing ? "Save changes" : "Create station"}
            </Button>
          </div>
        }
      >
        <StationForm
          key={editing?._id ?? "new"}
          initial={editing}
          submitting={submitting}
          error={formError}
          fieldErrors={fieldErrors}
          onSubmit={handleSubmit}
        />
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete station"
        description={
          <>
            Delete <span className="font-medium text-white">{deleting?.name}</span> (
            {deleting?.code})? This cannot be undone and is only possible when no routes,
            bookings or user assignments reference the station.
          </>
        }
        confirmLabel="Delete station"
        loading={deleteLoading}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={closeDelete}
      />
    </div>
  );
}

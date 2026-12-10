"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/api-errors";
import type { ApiMeta } from "@/types/api.types";
import type { RouteMutationInput, RouteRecord } from "@/types/route.types";
import type { StationRecord } from "@/types/station.types";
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
import { RouteForm } from "@/components/routes/route-form";
import {
  buildRouteListPath,
  getRouteFieldErrors,
  routeStopSummary,
} from "@/components/routes/route-utils";
import { buildStationListPath } from "@/components/stations/station-utils";

const PAGE_SIZE = 20;

interface Feedback {
  type: "success" | "error";
  message: string;
}

export function RouteManagement() {
  const router = useRouter();

  const [routes, setRoutes] = useState<RouteRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [stations, setStations] = useState<StationRecord[]>([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RouteRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [deleting, setDeleting] = useState<RouteRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<RouteRecord[]>(buildRouteListPath({ page, limit: PAGE_SIZE, search: search || undefined }))
      .then((result) => {
        if (ignore) return;
        setRoutes(result.data);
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
          setRoutes([]);
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Could not load routes.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [page, search, reloadToken, router]);

  useEffect(() => {
    let ignore = false;

    async function loadStations() {
      try {
        const first = await apiClient.get<StationRecord[]>(
          buildStationListPath({ page: 1, limit: 100 }),
        );
        const totalPages = first.meta?.totalPages ?? 1;
        let all = first.data;

        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, index) =>
              apiClient.get<StationRecord[]>(
                buildStationListPath({ page: index + 2, limit: 100 }),
              ),
            ),
          );
          all = [...all, ...rest.flatMap((result) => result.data)];
        }

        if (!ignore) {
          setStations(all);
          setStationsError(null);
        }
      } catch (error) {
        if (ignore) return;
        if (error instanceof ApiClientError && error.status === 401) {
          router.push("/login");
          return;
        }
        setStationsError(error instanceof Error ? error.message : "Could not load stations.");
      } finally {
        if (!ignore) setStationsLoading(false);
      }
    }

    void loadStations();

    return () => {
      ignore = true;
    };
  }, [router]);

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

  function openEdit(route: RouteRecord) {
    setEditing(route);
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

  async function handleSubmit(payload: RouteMutationInput) {
    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      if (editing) {
        await apiClient.patch<RouteRecord>(
          `/api/v1/routes?id=${encodeURIComponent(editing._id)}`,
          payload,
        );
        setFeedback({ type: "success", message: `Route "${payload.name}" updated.` });
        setFormOpen(false);
        setEditing(null);
        reload();
      } else {
        await apiClient.post<RouteRecord>("/api/v1/routes", payload);
        setFeedback({ type: "success", message: `Route "${payload.name}" created.` });
        setFormOpen(false);
        reload(true);
      }
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // 403/409 messages come from the backend and are shown verbatim.
      setFormError(error instanceof Error ? error.message : "Could not save the route.");
      if (error instanceof ApiClientError && error.status === 422) {
        setFieldErrors(getRouteFieldErrors(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openDelete(route: RouteRecord) {
    setDeleting(route);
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
      await apiClient.delete(`/api/v1/routes?id=${encodeURIComponent(deleting._id)}`);
      setFeedback({ type: "success", message: `Route "${deleting.name}" deleted.` });
      setDeleting(null);
      if (routes.length === 1 && page > 1) {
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
      setDeleteError(error instanceof Error ? error.message : "Could not delete the route.");
    } finally {
      setDeleteLoading(false);
    }
  }

  const stationNames = new Map(stations.map((station) => [station._id, station.name]));
  const totalPages = meta ? Math.max(meta.totalPages, 1) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Routes</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage the station sequences travelled by schedules.
          </p>
        </div>
        <Button onClick={openCreate}>
          <PlusIcon className="h-4 w-4" />
          New route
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
            Your account does not have permission to manage routes.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="flex flex-col gap-3 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">All routes</h2>
              <p className="text-xs text-slate-500">
                {meta ? `Showing ${routes.length} of ${meta.total}` : "Route network"}
                {search ? ` matching "${search}"` : ""}
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex w-full gap-2 sm:w-auto" role="search">
              <label htmlFor="route-search" className="sr-only">
                Search routes
              </label>
              <input
                id="route-search"
                type="search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder="Search by name or code"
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
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Stops</TableHeaderCell>
                <TableHeaderCell>Distance</TableHeaderCell>
                <TableHeaderCell>Active</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-slate-400">
                    Loading routes…
                  </TableCell>
                </TableRow>
              ) : routes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-slate-400">
                    {loadError
                      ? "Routes could not be loaded."
                      : search
                        ? "No routes match your search."
                        : "No routes have been added yet."}
                  </TableCell>
                </TableRow>
              ) : (
                routes.map((route) => {
                  const stopCount = route.stops?.length ?? 0;
                  const summary = routeStopSummary(route, stationNames);

                  return (
                    <TableRow key={route._id}>
                      <TableCell>
                        <div className="font-medium text-white">{route.name}</div>
                        {route.code ? (
                          <div className="mt-0.5 font-mono text-xs text-blue-300">
                            {route.code}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div>
                          {stopCount} {stopCount === 1 ? "stop" : "stops"}
                        </div>
                        {summary ? (
                          <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                            {summary}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        {route.totalDistanceKm === undefined
                          ? "-"
                          : `${route.totalDistanceKm} km`}
                      </TableCell>
                      <TableCell>
                        <Badge tone={route.isActive === false ? "slate" : "green"}>
                          {route.isActive === false ? "Inactive" : "Active"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => openEdit(route)}
                            aria-label={`Edit ${route.name}`}
                          >
                            <PencilIcon className="h-4 w-4" />
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-400 hover:text-red-300"
                            onClick={() => openDelete(route)}
                            aria-label={`Delete ${route.name}`}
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
              {meta ? ` · ${meta.total} route${meta.total === 1 ? "" : "s"}` : ""}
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
        title={editing ? "Edit route" : "New route"}
        description={
          editing
            ? `Update ${editing.name} and its ordered station stops.`
            : "Create a route from at least two ordered station stops."
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="route-form" loading={submitting}>
              {editing ? "Save changes" : "Create route"}
            </Button>
          </div>
        }
      >
        <RouteForm
          key={editing?._id ?? "new"}
          initial={editing}
          stations={stations}
          stationsLoading={stationsLoading}
          stationsError={stationsError}
          submitting={submitting}
          error={formError}
          fieldErrors={fieldErrors}
          onSubmit={handleSubmit}
        />
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete route"
        description={
          <>
            Delete <span className="font-medium text-white">{deleting?.name}</span>
            {deleting?.code ? ` (${deleting.code})` : ""}? This cannot be undone and is only
            possible when no schedules reference the route.
          </>
        }
        confirmLabel="Delete route"
        loading={deleteLoading}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={closeDelete}
      />
    </div>
  );
}

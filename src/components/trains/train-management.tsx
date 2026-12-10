"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { getFieldErrors, type FieldErrors } from "@/lib/api-errors";
import type { ApiMeta } from "@/types/api.types";
import type { TrainMutationInput, TrainRecord } from "@/types/train.types";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeTone } from "@/components/ui/badge";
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
import { TrainForm, humanize } from "@/components/trains/train-form";

interface Feedback {
  type: "success" | "error";
  message: string;
}

function statusTone(status?: string): BadgeTone {
  switch (status) {
    case "ACTIVE":
      return "green";
    case "MAINTENANCE":
      return "amber";
    case "INACTIVE":
      return "slate";
    default:
      return "slate";
  }
}

export function TrainManagement() {
  const router = useRouter();

  const [trains, setTrains] = useState<TrainRecord[]>([]);
  const [meta, setMeta] = useState<ApiMeta>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TrainRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const [deleting, setDeleting] = useState<TrainRecord | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fetchTrains = useCallback(async () => {
    try {
      const result = await apiClient.get<TrainRecord[]>("/api/v1/trains?limit=100");
      setTrains(result.data);
      setMeta(result.meta);
      setLoadError(null);
      setUnauthorized(false);
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      if (error instanceof ApiClientError && error.status === 403) {
        setUnauthorized(true);
        return;
      }
      setLoadError(error instanceof Error ? error.message : "Could not load trains.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    let ignore = false;

    apiClient
      .get<TrainRecord[]>("/api/v1/trains?limit=100")
      .then((result) => {
        if (ignore) return;
        setTrains(result.data);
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
          return;
        }
        setLoadError(error instanceof Error ? error.message : "Could not load trains.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [router]);

  async function reloadTrains() {
    setLoading(true);
    await fetchTrains();
  }

  function openCreate() {
    setEditing(null);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(train: TrainRecord) {
    setEditing(train);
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

  async function handleSubmit(input: TrainMutationInput) {
    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      if (editing) {
        await apiClient.patch<TrainRecord>(
          `/api/v1/trains?id=${encodeURIComponent(editing._id)}`,
          input,
        );
        setFeedback({ type: "success", message: `Train "${input.code}" updated.` });
      } else {
        await apiClient.post<TrainRecord>("/api/v1/trains", input);
        setFeedback({ type: "success", message: `Train "${input.code}" created.` });
      }
      setFormOpen(false);
      setEditing(null);
      await reloadTrains();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      setFormError(error instanceof Error ? error.message : "Could not save the train.");
      if (error instanceof ApiClientError && error.status === 422) {
        setFieldErrors(getFieldErrors(error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openDelete(train: TrainRecord) {
    setDeleting(train);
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
      await apiClient.delete(`/api/v1/trains?id=${encodeURIComponent(deleting._id)}`);
      setFeedback({ type: "success", message: `Train "${deleting.code}" deleted.` });
      setDeleting(null);
      await reloadTrains();
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        router.push("/login");
        return;
      }
      // Keeps 409 referential-integrity messages visible in the dialog.
      setDeleteError(error instanceof Error ? error.message : "Could not delete the train.");
    } finally {
      setDeleteLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-white">Trains</h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage the rolling stock used by schedules, coaches and seats.
          </p>
        </div>
        <Button onClick={openCreate}>
          <PlusIcon className="h-4 w-4" />
          New train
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
            Your account does not have permission to manage trains.
          </p>
        </section>
      ) : (
        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-900/60">
          <div className="flex flex-col gap-1 border-b border-white/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-sm font-semibold text-white">All trains</h2>
            <p className="text-xs text-slate-500">
              {meta ? `Showing ${trains.length} of ${meta.total}` : "Rolling-stock fleet"}
              {meta && meta.total > trains.length ? " - pagination is not available yet" : ""}
            </p>
          </div>

          {loadError ? (
            <div className="space-y-3 p-4">
              <Alert variant="error">{loadError}</Alert>
              <Button variant="secondary" size="sm" onClick={() => void reloadTrains()}>
                Try again
              </Button>
            </div>
          ) : null}

          <Table>
            <TableHead>
              <TableRow>
                <TableHeaderCell>Code</TableHeaderCell>
                <TableHeaderCell>Name</TableHeaderCell>
                <TableHeaderCell>Type</TableHeaderCell>
                <TableHeaderCell>Status</TableHeaderCell>
                <TableHeaderCell>Active</TableHeaderCell>
                <TableHeaderCell className="text-right">Actions</TableHeaderCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-400">
                    Loading trains…
                  </TableCell>
                </TableRow>
              ) : trains.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-slate-400">
                    {loadError ? "Trains could not be loaded." : "No trains have been added yet."}
                  </TableCell>
                </TableRow>
              ) : (
                trains.map((train) => (
                  <TableRow key={train._id}>
                    <TableCell className="font-mono text-xs text-blue-300">
                      {train.code}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-white">{train.name}</div>
                      {train.description ? (
                        <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {train.description}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell>{train.trainType ? humanize(train.trainType) : "-"}</TableCell>
                    <TableCell>
                      <Badge tone={statusTone(train.status)}>
                        {train.status ? humanize(train.status) : "Unknown"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge tone={train.isActive === false ? "slate" : "green"}>
                        {train.isActive === false ? "Inactive" : "Active"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(train)}
                          aria-label={`Edit ${train.name}`}
                        >
                          <PencilIcon className="h-4 w-4" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-red-400 hover:text-red-300"
                          onClick={() => openDelete(train)}
                          aria-label={`Delete ${train.name}`}
                        >
                          <TrashIcon className="h-4 w-4" />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </section>
      )}

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Edit train" : "New train"}
        description={
          editing
            ? `Update the details of ${editing.code}.`
            : "Add a train to the rolling-stock fleet."
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeForm} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="train-form" loading={submitting}>
              {editing ? "Save changes" : "Create train"}
            </Button>
          </div>
        }
      >
        <TrainForm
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
        title="Delete train"
        description={
          <>
            Delete <span className="font-medium text-white">{deleting?.name}</span> (
            {deleting?.code})? This cannot be undone and is only possible when no coaches
            or schedules reference the train.
          </>
        }
        confirmLabel="Delete train"
        loading={deleteLoading}
        error={deleteError}
        onConfirm={() => void handleDelete()}
        onClose={closeDelete}
      />
    </div>
  );
}

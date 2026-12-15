"use client";

import { useEffect, useState } from "react";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";

interface PassengerAccount {
  _id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  phone: string | null;
  address: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  bookingSummary?: { totalBookings: number } | null;
}

interface PassengerStats {
  totalPassengers: number;
  activePassengers: number;
  inactivePassengers: number;
  recentlyRegisteredPassengers: number;
}

interface ListResponse {
  items: PassengerAccount[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  stats: PassengerStats;
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function StatCard({ label, value, tone }: { label: string; value: number; tone: "blue" | "green" | "amber" | "slate" }) {
  const toneClass =
    tone === "green"
      ? "text-emerald-300 bg-emerald-500/10 ring-emerald-500/20"
      : tone === "amber"
        ? "text-amber-300 bg-amber-500/10 ring-amber-500/20"
        : tone === "blue"
          ? "text-cyan-300 bg-cyan-500/10 ring-cyan-500/20"
          : "text-slate-200 bg-white/5 ring-white/10";
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">{label}</p>
      <div className="mt-3 flex items-end justify-between gap-3">
        <p className="text-3xl font-semibold text-white">{value}</p>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset ${toneClass}`}>Live</span>
      </div>
    </div>
  );
}

export function PassengerManagement() {
  const [items, setItems] = useState<PassengerAccount[]>([]);
  const [stats, setStats] = useState<PassengerStats | null>(null);
  const [meta, setMeta] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [status, setStatus] = useState<"" | "active" | "inactive">("");
  const [page, setPage] = useState(1);

  const [selected, setSelected] = useState<PassengerAccount | null>(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<PassengerAccount | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "10");
        if (search.trim()) params.set("search", search.trim());
        if (status) params.set("status", status);
        const res = await apiClient.get<ListResponse>(`/api/v1/admin/passengers?${params.toString()}`);
        const data = res.data as unknown as ListResponse;
        if (cancelled) return;
        setItems(data.items ?? []);
        setMeta(data.meta ?? { page: 1, limit: 10, total: 0, totalPages: 0 });
        setStats(data.stats ?? null);
        setError(null);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof ApiClientError ? e.message : "Failed to load passengers.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, search, status, reloadToken]);

  async function openDetails(account: PassengerAccount) {
    setDetailsError(null);
    setSelected(account);
    setDetailsLoading(true);
    try {
      const res = await apiClient.get<PassengerAccount>(`/api/v1/admin/passengers/${account._id}`);
      setSelected(res.data);
    } catch (e) {
      setDetailsError(e instanceof ApiClientError ? e.message : "Failed to load passenger details.");
    } finally {
      setDetailsLoading(false);
    }
  }

  async function handleStatusChange() {
    if (!confirmTarget) return;
    setStatusLoading(true);
    setActionMessage(null);
    try {
      const nextIsActive = !confirmTarget.isActive;
      const res = await apiClient.patch<PassengerAccount>(`/api/v1/admin/passengers/${confirmTarget._id}/status`, {
        isActive: nextIsActive,
      });
      const updated = res.data;
      setItems((prev) => prev.map((p) => (p._id === updated._id ? { ...p, ...updated } : p)));
      setSelected((prev) => (prev && prev._id === updated._id ? { ...prev, ...updated } : prev));
      setActionMessage({
        type: "success",
        text: nextIsActive ? "Passenger account activated." : "Passenger account deactivated.",
      });
      setConfirmTarget(null);
      setLoading(true);
      setReloadToken((t) => t + 1);
    } catch (e) {
      setActionMessage({
        type: "error",
        text: e instanceof ApiClientError ? e.message : "Failed to update account status.",
      });
    } finally {
      setStatusLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-300">Admin</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">Passenger Management</h1>
        <p className="mt-2 text-sm text-slate-400">Manage passenger accounts, review profiles, and control account access safely.</p>
      </div>

      {actionMessage ? <Alert variant={actionMessage.type === "success" ? "success" : "error"}>{actionMessage.text}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Passengers" value={stats?.totalPassengers ?? 0} tone="blue" />
        <StatCard label="Active Passengers" value={stats?.activePassengers ?? 0} tone="green" />
        <StatCard label="Inactive Passengers" value={stats?.inactivePassengers ?? 0} tone="amber" />
        <StatCard label="Registered (30 Days)" value={stats?.recentlyRegisteredPassengers ?? 0} tone="slate" />
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
        <div className="grid gap-3 md:grid-cols-[1fr_180px_auto_auto] md:items-end">
          <Input
            label="Search"
            name="search"
            placeholder="Search by name or email"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Select
            label="Account status"
            name="status"
            value={status}
            onChange={(e) => {
              setLoading(true);
              setError(null);
              setStatus(e.target.value as "" | "active" | "inactive");
              setPage(1);
            }}
            options={[
              { value: "", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
          />
          <Button
            type="button"
            onClick={() => {
              setLoading(true);
              setError(null);
              setPage(1);
              setSearch(searchInput);
            }}
          >
            Search
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setLoading(true);
              setError(null);
              setSearchInput("");
              setSearch("");
              setStatus("");
              setPage(1);
            }}
          >
            Reset
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-white">Passenger accounts</h2>
          <p className="text-xs text-slate-400">{meta.total} total</p>
        </div>

        {error ? <Alert variant="error">{error}</Alert> : null}
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-400">Loading passengers...</p>
        ) : items.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No passengers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-white/10 text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-400">
                  <th className="px-3 py-3 font-medium">Passenger</th>
                  <th className="px-3 py-3 font-medium">Email</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Registered</th>
                  <th className="px-3 py-3 font-medium">Phone</th>
                  <th className="px-3 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {items.map((p) => (
                  <tr key={p._id} className="hover:bg-white/[0.02]">
                    <td className="px-3 py-3 text-white">{p.name || "—"}</td>
                    <td className="px-3 py-3 text-slate-300">{p.email || "—"}</td>
                    <td className="px-3 py-3">
                      <Badge tone={p.isActive ? "green" : "amber"}>{p.isActive ? "Active" : "Inactive"}</Badge>
                    </td>
                    <td className="px-3 py-3 text-slate-400">{formatDate(p.createdAt)}</td>
                    <td className="px-3 py-3 text-slate-400">{p.phone || "—"}</td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="secondary" size="sm" onClick={() => void openDetails(p)}>
                          View
                        </Button>
                        <Button
                          type="button"
                          variant={p.isActive ? "danger" : "primary"}
                          size="sm"
                          onClick={() => setConfirmTarget(p)}
                        >
                          {p.isActive ? "Deactivate" : "Activate"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
          <p className="text-xs text-slate-400">
            Page {meta.page} of {Math.max(meta.totalPages, 1)}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" size="sm" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setError(null); setPage((p) => p - 1); }}>
              Previous
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={page >= Math.max(meta.totalPages, 1) || loading}
              onClick={() => { setLoading(true); setError(null); setPage((p) => p + 1); }}
            >
              Next
            </Button>
          </div>
        </div>
      </div>

      <Modal open={!!selected} onClose={() => { setSelected(null); setDetailsError(null); }} title="Passenger Details">
        {detailsLoading ? <p className="text-sm text-slate-400">Loading details...</p> : null}
        {detailsError ? <Alert variant="error">{detailsError}</Alert> : null}
        {selected ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><p className="text-xs text-slate-500">Full name</p><p className="text-sm text-white">{selected.name || "—"}</p></div>
              <div><p className="text-xs text-slate-500">Email</p><p className="text-sm text-white">{selected.email || "—"}</p></div>
              <div><p className="text-xs text-slate-500">Account status</p><div className="mt-1"><Badge tone={selected.isActive ? "green" : "amber"}>{selected.isActive ? "Active" : "Inactive"}</Badge></div></div>
              <div><p className="text-xs text-slate-500">Registration date</p><p className="text-sm text-slate-200">{formatDate(selected.createdAt)}</p></div>
              <div><p className="text-xs text-slate-500">Phone</p><p className="text-sm text-slate-200">{selected.phone || "—"}</p></div>
              <div><p className="text-xs text-slate-500">Last login</p><p className="text-sm text-slate-200">{formatDate(selected.lastLoginAt)}</p></div>
              <div className="sm:col-span-2"><p className="text-xs text-slate-500">Address</p><p className="text-sm text-slate-200">{selected.address || "—"}</p></div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Booking summary</p>
              <p className="mt-2 text-sm text-slate-200">
                Total bookings: <span className="font-semibold text-white">{selected.bookingSummary?.totalBookings ?? "—"}</span>
              </p>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={!!confirmTarget}
        title={confirmTarget?.isActive ? "Deactivate passenger account?" : "Activate passenger account?"}
        description={
          confirmTarget?.isActive
            ? "This passenger will be signed out of protected features until reactivated."
            : "This passenger will regain access to protected passenger features."
        }
        confirmLabel={confirmTarget?.isActive ? "Deactivate" : "Activate"}
        loading={statusLoading}
        onConfirm={() => void handleStatusChange()}
        onClose={() => { if (!statusLoading) setConfirmTarget(null); }}
      />
    </div>
  );
}

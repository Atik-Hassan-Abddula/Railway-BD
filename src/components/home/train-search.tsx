"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import type { StationRecord } from "@/types/station.types";
import { buildStationListPath } from "@/components/stations/station-utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

/**
 * Public journey search. Station data comes from the real Station API when a
 * session exists (the endpoint requires authentication). There is no public
 * schedule-search or booking page yet, so submitting never fabricates results.
 */
export function TrainSearch() {
  const { data, isPending } = useSession();
  const isAuthenticated = Boolean(data?.user);

  const [stations, setStations] = useState<StationRecord[]>([]);
  const [stationsLoading, setStationsLoading] = useState(false);
  const [stationsError, setStationsError] = useState<string | null>(null);

  const [fromStationId, setFromStationId] = useState("");
  const [toStationId, setToStationId] = useState("");
  const [journeyDate, setJourneyDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let ignore = false;

    async function loadStations() {
      setStationsLoading(true);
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
          setStationsError("Your session expired. Sign in again to load stations.");
          return;
        }
        setStationsError(
          error instanceof Error ? error.message : "Could not load stations.",
        );
      } finally {
        if (!ignore) setStationsLoading(false);
      }
    }

    void loadStations();
    return () => {
      ignore = true;
    };
  }, [isAuthenticated]);

  const stationOptions = isAuthenticated
    ? stations.map((station) => ({
        value: station._id,
        label: `${station.name} (${station.code})`,
      }))
    : [];
  const toStationOptions = stationOptions.filter(
    (option) => option.value !== fromStationId,
  );

  const stationsUnavailable =
    !isAuthenticated || stationsLoading || Boolean(stationsError);

  const stationPlaceholder = isPending
    ? "Checking session…"
    : !isAuthenticated
      ? "Sign in to load stations"
      : stationsLoading
        ? "Loading stations…"
        : stationsError
          ? "Stations unavailable"
          : "Select a station";

  function handleFromChange(value: string) {
    setFromStationId(value);
    if (value === toStationId) setToStationId("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setFormError(null);

    if (!isAuthenticated) {
      setFormError("Sign in to search trains.");
      return;
    }
    if (!fromStationId || !toStationId || !journeyDate) {
      setFormError("Choose both stations and a journey date.");
      return;
    }
    if (fromStationId === toStationId) {
      setFormError("Origin and destination must be different.");
      return;
    }

    setNotice(
      "Train search is not available yet. Route and schedule browsing will be enabled in a later phase.",
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? <Alert variant="error">{formError}</Alert> : null}
      {notice ? (
        <Alert variant="info" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      ) : null}
      {stationsError ? <Alert variant="error">{stationsError}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          label="From station"
          name="fromStationId"
          value={fromStationId}
          onChange={(event) => handleFromChange(event.target.value)}
          options={stationOptions}
          placeholder={stationPlaceholder}
          disabled={stationsUnavailable}
        />
        <Select
          label="To station"
          name="toStationId"
          value={toStationId}
          onChange={(event) => setToStationId(event.target.value)}
          options={toStationOptions}
          placeholder={!fromStationId ? "Select origin first" : stationPlaceholder}
          disabled={stationsUnavailable || !fromStationId}
        />
        <Input
          label="Journey date"
          name="journeyDate"
          type="date"
          value={journeyDate}
          onChange={(event) => setJourneyDate(event.target.value)}
          disabled={!isAuthenticated}
        />
        <div className="flex items-end">
          <Button type="submit" className="w-full">
            Search Trains
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
        <p>Search is a preview: live results and booking are not available in this build.</p>
        {!isPending && !isAuthenticated ? (
          <p>
            <Link href="/login" className="font-medium text-blue-400 hover:text-blue-300">
              Sign in
            </Link>{" "}
            to load station data.
          </p>
        ) : null}
      </div>
    </form>
  );
}

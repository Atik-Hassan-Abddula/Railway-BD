"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import type { PublicStationSummary } from "@/types/public-search.types";
import {
  buildPublicStationListPath,
  buildTrainSearchPagePath,
} from "@/components/search/search-utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SwapIcon } from "@/components/ui/icons";
import { Select } from "@/components/ui/select";

/**
 * Passenger journey search. Uses the anonymous public station catalogue and
 * navigates to the results page; no train availability is fabricated here.
 */
export function TrainSearch() {
  const router = useRouter();

  const [stations, setStations] = useState<PublicStationSummary[]>([]);
  const [stationsLoading, setStationsLoading] = useState(true);
  const [stationsError, setStationsError] = useState<string | null>(null);

  const [fromStationId, setFromStationId] = useState("");
  const [toStationId, setToStationId] = useState("");
  const [journeyDate, setJourneyDate] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadStations() {
      try {
        const first = await apiClient.get<PublicStationSummary[]>(
          buildPublicStationListPath({ page: 1, limit: 100 }),
        );
        const totalPages = first.meta?.totalPages ?? 1;
        let all = first.data;

        if (totalPages > 1) {
          const rest = await Promise.all(
            Array.from({ length: totalPages - 1 }, (_, index) =>
              apiClient.get<PublicStationSummary[]>(
                buildPublicStationListPath({ page: index + 2, limit: 100 }),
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
        setStationsError(
          error instanceof ApiClientError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Could not load stations.",
        );
      } finally {
        if (!ignore) setStationsLoading(false);
      }
    }

    void loadStations();
    return () => {
      ignore = true;
    };
  }, []);

  const stationOptions = stations.map((station) => ({
    value: station._id,
    label: `${station.name} (${station.code})`,
  }));
  const toStationOptions = stationOptions.filter(
    (option) => option.value !== fromStationId,
  );

  const stationPlaceholder = stationsLoading
    ? "Loading stations…"
    : stationsError
      ? "Stations unavailable"
      : stations.length === 0
        ? "No stations available"
        : "Select a station";

  function handleFromChange(value: string) {
    setFromStationId(value);
    if (value === toStationId) setToStationId("");
    setFormError(null);
  }

  function handleSwap() {
    setFromStationId(toStationId);
    setToStationId(fromStationId);
    setFormError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (!fromStationId || !toStationId || !journeyDate) {
      setFormError("Choose both stations and a journey date.");
      return;
    }
    if (fromStationId === toStationId) {
      setFormError("Origin and destination must be different.");
      return;
    }

    router.push(
      buildTrainSearchPagePath({
        fromStationId,
        toStationId,
        date: journeyDate,
      }),
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {formError ? <Alert variant="error">{formError}</Alert> : null}
      {stationsError ? <Alert variant="error">{stationsError}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Select
          label="From station"
          name="fromStationId"
          value={fromStationId}
          onChange={(event) => handleFromChange(event.target.value)}
          options={stationOptions}
          placeholder={stationPlaceholder}
          disabled={stationsLoading || Boolean(stationsError)}
        />
        <Select
          label="To station"
          name="toStationId"
          value={toStationId}
          onChange={(event) => {
            setToStationId(event.target.value);
            setFormError(null);
          }}
          options={toStationOptions}
          placeholder={!fromStationId ? "Select origin first" : stationPlaceholder}
          disabled={stationsLoading || Boolean(stationsError) || !fromStationId}
        />
        <Input
          label="Journey date"
          name="journeyDate"
          type="date"
          value={journeyDate}
          onChange={(event) => {
            setJourneyDate(event.target.value);
            setFormError(null);
          }}
        />
        <div className="flex items-end">
          <Button type="submit" className="w-full" disabled={stationsLoading}>
            Search Trains
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleSwap}
          disabled={!fromStationId && !toStationId}
          aria-label="Swap From and To stations"
        >
          <SwapIcon className="h-4 w-4" />
          Swap stations
        </Button>
        <p className="text-xs text-slate-400">
          Real station data · departures, fares and seat summaries appear in the results.
        </p>
      </div>
    </form>
  );
}

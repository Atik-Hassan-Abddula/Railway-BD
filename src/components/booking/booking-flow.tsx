"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiClientError, apiClient } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import type { BookingPassengerPayload, BookingRecord } from "@/types/booking.types";
import type { PublicTrainScheduleDetails } from "@/types/public-search.types";
import { formatScheduleDateTime } from "@/components/schedules/schedule-utils";
import { toJourneyDateKey } from "@/utils/date-time";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { SeatMap } from "@/components/booking/seat-map";
import { buildPriceBreakdown } from "@/components/booking/booking-price";
import { buildTrainDetailsPath } from "@/components/trains/train-board-utils";

const MAX_PASSENGERS = 6;
const PHONE_PATTERN = /^(\+?880|0)1[3-9]\d{8}$/;

interface PassengerDraft {
  name: string;
  age: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  passengerType: "ADULT" | "CHILD" | "STUDENT";
  idType: "NID" | "PASSPORT" | "BIRTH_CERTIFICATE" | "NONE";
  idNumber: string;
}

function emptyPassenger(): PassengerDraft {
  return {
    name: "",
    age: "",
    gender: "MALE",
    passengerType: "ADULT",
    idType: "NONE",
    idNumber: "",
  };
}

function newIdempotencyKey(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `bk-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function bookingStatusTone(status: string): "blue" | "green" | "amber" | "red" | "slate" {
  if (status === "CONFIRMED") return "green";
  if (status === "PENDING") return "amber";
  if (status === "CANCELLED" || status === "EXPIRED") return "red";
  if (status === "PAYMENT_REVIEW") return "amber";
  return "slate";
}

export interface BookingFlowProps {
  scheduleId: string;
  initial: {
    journeyDate?: string;
    fromStationId?: string;
    toStationId?: string;
  };
}

export function BookingFlow({ scheduleId, initial }: BookingFlowProps) {
  const router = useRouter();
  const { data: session } = useSession();

  const [details, setDetails] = useState<PublicTrainScheduleDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [fromStationId, setFromStationId] = useState(initial.fromStationId ?? "");
  const [toStationId, setToStationId] = useState(initial.toStationId ?? "");

  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [passengers, setPassengers] = useState<PassengerDraft[]>([]);
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BookingRecord | null>(null);
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let ignore = false;
    // Wait until both (or neither) station filter values are present.
    if ((fromStationId && !toStationId) || (!fromStationId && toStationId)) return;

    apiClient
      .get<PublicTrainScheduleDetails>(
        buildTrainDetailsPath(scheduleId, {
          journeyDate: initial.journeyDate,
          fromStationId: fromStationId || undefined,
          toStationId: toStationId || undefined,
        }),
      )
      .then((response) => {
        if (ignore) return;
        setDetails(response.data);
        setLoadError(null);
        setSelectedSeatIds([]);
        setPassengers([]);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        if (caught instanceof ApiClientError && caught.status === 401) {
          router.push(`/login?next=${encodeURIComponent(`/book/${scheduleId}`)}`);
          return;
        }
        setLoadError(caught instanceof Error ? caught.message : "Could not load this train.");
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [scheduleId, initial.journeyDate, fromStationId, toStationId, reloadToken, router]);

  useEffect(() => {
    let ignore = false;
    apiClient
      .get<{ phone?: string }>("/api/v1/users")
      .then((profile) => {
        if (ignore) return;
        if (profile.data.phone) setContactPhone((current) => current || profile.data.phone || "");
      })
      .catch(() => undefined);
    return () => {
      ignore = true;
    };
  }, []);

  const seatIndex = useMemo(() => {
    const map = new Map<
      string,
      {
        coachId: string;
        coachCode: string;
        coachType: string;
        seatNumber: string;
        fare: number | null;
      }
    >();
    for (const coach of details?.coaches ?? []) {
      for (const seat of coach.seats) {
        map.set(seat._id, {
          coachId: coach._id,
          coachCode: coach.code,
          coachType: coach.coachType,
          seatNumber: seat.seatNumber,
          // Server-provided per-coach fare; no client-side formula.
          fare: typeof coach.farePerSeat === "number" ? coach.farePerSeat : null,
        });
      }
    }
    return map;
  }, [details]);

  const pricing = useMemo(
    () => buildPriceBreakdown(selectedSeatIds, seatIndex),
    [selectedSeatIds, seatIndex],
  );

  function toggleSeat(seatId: string) {
    setConflict(null);
    setSubmitError(null);
    // Defense in depth: the seat map already disables unpriced coaches.
    if (typeof seatIndex.get(seatId)?.fare !== "number") return;
    if (selectedSeatIds.includes(seatId)) {
      const index = selectedSeatIds.indexOf(seatId);
      setSelectedSeatIds((current) => current.filter((id) => id !== seatId));
      setPassengers((current) => current.filter((_, i) => i !== index));
      return;
    }
    if (selectedSeatIds.length >= MAX_PASSENGERS) return;
    setSelectedSeatIds((current) => [...current, seatId]);
    setPassengers((current) => [...current, emptyPassenger()]);
  }

  function updatePassenger(index: number, patch: Partial<PassengerDraft>) {
    setPassengers((current) =>
      current.map((passenger, i) => (i === index ? { ...passenger, ...patch } : passenger)),
    );
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[`passenger-${index}-${key}`];
      return next;
    });
  }

  function validate(): boolean {
    const errors: Record<string, string> = {};
    if (selectedSeatIds.length === 0) errors.seats = "Select at least one seat.";
    if (selectedSeatIds.length > MAX_PASSENGERS) {
      errors.seats = `Select at most ${MAX_PASSENGERS} seats.`;
    }
    passengers.forEach((passenger, index) => {
      if (passenger.name.trim().length < 2) {
        errors[`passenger-${index}-name`] = "Enter the passenger's full name.";
      }
      const age = Number(passenger.age);
      if (!passenger.age || !Number.isInteger(age) || age < 0 || age > 120) {
        errors[`passenger-${index}-age`] = "Enter a valid age (0-120).";
      }
    });
    const effectiveName = contactName || session?.user?.name || "";
    const effectiveEmail = contactEmail || session?.user?.email || "";
    if (effectiveName.trim().length < 2) errors.contactName = "Enter a contact name.";
    if (!PHONE_PATTERN.test(contactPhone.trim())) {
      errors.contactPhone = "Enter a valid Bangladeshi mobile number.";
    }
    if (effectiveEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(effectiveEmail.trim())) {
      errors.contactEmail = "Enter a valid email address.";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || !details) return;
    setSubmitError(null);
    setConflict(null);
    if (!validate()) return;
    if (!pricing.complete) {
      setSubmitError(
        "Select seats with an available fare before creating the booking.",
      );
      return;
    }

    const payload = {
      scheduleId,
      journeyDate: details.journeyDate,
      fromStationId: details.from.station._id,
      toStationId: details.to.station._id,
      selectedSeatIds,
      passengers: passengers.map<BookingPassengerPayload>((passenger) => ({
        name: passenger.name.trim(),
        age: Number(passenger.age),
        gender: passenger.gender,
        passengerType: passenger.passengerType,
        idType: passenger.idType,
        ...(passenger.idNumber.trim() ? { idNumber: passenger.idNumber.trim() } : {}),
      })),
      contactName: (contactName || session?.user?.name || "").trim(),
      contactPhone: contactPhone.trim(),
      ...(contactEmail || session?.user?.email
        ? { contactEmail: (contactEmail || session?.user?.email || "").trim() }
        : {}),
    };

    const signature = JSON.stringify(payload);
    if (!idempotencyRef.current || idempotencyRef.current.signature !== signature) {
      idempotencyRef.current = { signature, key: newIdempotencyKey() };
    }
    const idempotencyKey = idempotencyRef.current.key;

    setSubmitting(true);
    try {
      const response = await apiClient.post<BookingRecord>("/api/v1/bookings", payload, {
        headers: { "Idempotency-Key": idempotencyKey },
      });
      setResult(response.data);
      if (response.data.status === "CONFIRMED") {
        toast.success("Ticket confirmed successfully.");
      } else {
        toast.success("Booking created successfully.");
      }
    } catch (caught) {
      if (caught instanceof ApiClientError && caught.status === 409) {
        const message = `${caught.message} Availability has been refreshed - please reselect your seats.`;
        setConflict(message);
        toast.error("Selected seats are no longer available. Please reselect.");
        setSelectedSeatIds([]);
        setPassengers([]);
        idempotencyRef.current = null;
        setLoading(true);
        setReloadToken((token) => token + 1);
      } else if (caught instanceof ApiClientError && caught.status === 401) {
        router.push(
          `/login?next=${encodeURIComponent(`/book/${scheduleId}`)}`,
        );
      } else {
        const message =
          caught instanceof Error ? caught.message : "Could not create the booking.";
        setSubmitError(message);
        toast.error(message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (result) {
    const seats = result.seatAssignments ?? [];
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
          <Badge tone={bookingStatusTone(result.status)}>{result.status}</Badge>
          <h1 className="mt-3 text-2xl font-semibold text-white">
            {result.status === "CONFIRMED" ? "Booking confirmed" : "Booking created"}
          </h1>
          <p className="mt-1 text-sm text-slate-300">
            Reference <span className="font-mono text-white">{result.reference}</span>
          </p>
          <p className="mt-3 text-sm text-slate-400">
            {result.status === "PENDING"
              ? "Your seats are HELD, not confirmed. Complete payment before the hold expires."
              : "Your seats are confirmed."}
          </p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Total amount</dt>
              <dd className="font-semibold text-white">BDT {result.totalAmount}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Payment</dt>
              <dd className="text-slate-200">{result.paymentStatus}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Journey date</dt>
              <dd className="text-slate-200">
                {toJourneyDateKey(result.journeyDate) || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Hold expires</dt>
              <dd className="text-slate-200">
                {result.expiresAt
                  ? formatScheduleDateTime(String(result.expiresAt))
                  : "No hold expiry"}
              </dd>
            </div>
          </dl>
          {seats.length > 0 ? (
            <ul className="mt-4 space-y-1 text-sm text-slate-300">
              {seats.map((seat) => (
                <li key={seat.seatId}>
                  {seat.coachCode ?? "Coach"} · seat {seat.seatNumber ?? seat.seatId} ·{" "}
                  {seat.status}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/dashboard/bookings/${result._id}`}
            className="inline-flex h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-500"
          >
            View booking
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex h-10 items-center rounded-lg border border-white/10 px-4 text-sm font-medium text-slate-200 hover:bg-white/5"
          >
            My bookings
          </Link>
          <Link
            href="/trains"
            className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-medium text-slate-300 hover:bg-white/5"
          >
            Book another journey
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate>
      <div>
        <h1 className="text-2xl font-semibold text-white">Book your journey</h1>
        <p className="mt-1 text-sm text-slate-400">
          Choose your boarding stations, coach and seats, then enter passenger details.
        </p>
      </div>

      {loadError ? (
        <div className="space-y-3">
          <Alert variant="error">{loadError}</Alert>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setLoading(true);
              setReloadToken((t) => t + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}

      {loading ? (
        <p className="rounded-xl border border-white/10 bg-slate-900/50 p-8 text-center text-sm text-slate-400">
          Loading journey and seat map…
        </p>
      ) : null}

      {details ? (
        <>
          <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {details.train.name}{" "}
                  <span className="font-mono text-xs font-normal text-blue-300">
                    {details.train.code}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  {details.route.name} · {details.journeyDate} ·{" "}
                  {formatScheduleDateTime(details.departureAt)}
                </p>
              </div>
              <Badge tone="blue">{details.scheduleStatus}</Badge>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Select
                label="Boarding station"
                name="fromStationId"
                value={fromStationId || details.from.station._id}
                onChange={(event) => {
                  const value = event.target.value;
                  const previousFrom = fromStationId || details.from.station._id;
                  setLoading(true);
                  setFromStationId(value);
                  if (value === toStationId) {
                    // Swap instead of leaving one side empty (which would
                    // pause loading forever).
                    setToStationId(previousFrom);
                  } else if (!toStationId) {
                    setToStationId(details.to.station._id);
                  }
                }}
                options={details.route.stops.map((stop) => ({
                  value: stop.station._id,
                  label: `${stop.sequence}. ${stop.station.name} (${stop.station.code})`,
                }))}
              />
              <Select
                label="Destination station"
                name="toStationId"
                value={toStationId || details.to.station._id}
                onChange={(event) => {
                  const value = event.target.value;
                  const previousTo = toStationId || details.to.station._id;
                  setLoading(true);
                  setToStationId(value);
                  if (value === fromStationId) {
                    setFromStationId(previousTo);
                  } else if (!fromStationId) {
                    setFromStationId(details.from.station._id);
                  }
                }}
                options={details.route.stops.map((stop) => ({
                  value: stop.station._id,
                  label: `${stop.sequence}. ${stop.station.name} (${stop.station.code})`,
                }))}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500">
              {details.distanceKm} km · Fare per passenger is shown for each coach class
              below.
            </p>
          </section>

          <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Select seats</h2>
              <span className="text-xs text-slate-400">
                1-{MAX_PASSENGERS} passengers · {selectedSeatIds.length} selected
              </span>
            </div>
            {fieldErrors.seats ? (
              <p className="mt-2 text-xs text-red-400">{fieldErrors.seats}</p>
            ) : null}
            <div className="mt-4">
              <SeatMap
                coaches={details.coaches}
                selectedSeatIds={selectedSeatIds}
                onToggleSeat={toggleSeat}
                maxSeats={MAX_PASSENGERS}
              />
            </div>
            {!details.inventory ? (
              <Alert variant="error" className="mt-3">
                Inventory is not open for this departure, so seats cannot be booked.
              </Alert>
            ) : null}
          </section>

          {selectedSeatIds.length > 0 ? (
            <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 sm:p-5">
              <h2 className="text-base font-semibold text-white">Passenger details</h2>
              <div className="mt-4 space-y-4">
                {selectedSeatIds.map((seatId, index) => {
                  const seat = seatIndex.get(seatId);
                  const seatFare = seat?.fare ?? null;
                  const passenger = passengers[index] ?? emptyPassenger();
                  return (
                    <fieldset
                      key={seatId}
                      className="rounded-xl border border-white/10 p-4"
                    >
                      <legend className="px-1 text-xs font-medium text-blue-300">
                        Passenger {index + 1} · {seat?.coachCode ?? "Coach"} seat{" "}
                        {seat?.seatNumber ?? seatId}
                        {typeof seatFare === "number"
                          ? ` · BDT ${seatFare}`
                          : " · Fare unavailable"}
                      </legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          label="Full name"
                          name={`passenger-${index}-name`}
                          value={passenger.name}
                          onChange={(event) =>
                            updatePassenger(index, { name: event.target.value })
                          }
                          error={fieldErrors[`passenger-${index}-name`]}
                          required
                        />
                        <Input
                          label="Age"
                          name={`passenger-${index}-age`}
                          type="number"
                          min={0}
                          max={120}
                          value={passenger.age}
                          onChange={(event) =>
                            updatePassenger(index, { age: event.target.value })
                          }
                          error={fieldErrors[`passenger-${index}-age`]}
                          required
                        />
                        <Select
                          label="Gender"
                          name={`passenger-${index}-gender`}
                          value={passenger.gender}
                          onChange={(event) =>
                            updatePassenger(index, {
                              gender: event.target.value as PassengerDraft["gender"],
                            })
                          }
                          options={[
                            { value: "MALE", label: "Male" },
                            { value: "FEMALE", label: "Female" },
                            { value: "OTHER", label: "Other" },
                          ]}
                        />
                        <Select
                          label="Passenger type"
                          name={`passenger-${index}-type`}
                          value={passenger.passengerType}
                          onChange={(event) =>
                            updatePassenger(index, {
                              passengerType: event.target
                                .value as PassengerDraft["passengerType"],
                            })
                          }
                          options={[
                            { value: "ADULT", label: "Adult" },
                            { value: "CHILD", label: "Child" },
                            { value: "STUDENT", label: "Student" },
                          ]}
                        />
                        <Select
                          label="ID type"
                          name={`passenger-${index}-idType`}
                          value={passenger.idType}
                          onChange={(event) =>
                            updatePassenger(index, {
                              idType: event.target.value as PassengerDraft["idType"],
                            })
                          }
                          options={[
                            { value: "NONE", label: "No ID" },
                            { value: "NID", label: "NID" },
                            { value: "PASSPORT", label: "Passport" },
                            { value: "BIRTH_CERTIFICATE", label: "Birth certificate" },
                          ]}
                        />
                        <Input
                          label="ID number"
                          name={`passenger-${index}-idNumber`}
                          value={passenger.idNumber}
                          onChange={(event) =>
                            updatePassenger(index, { idNumber: event.target.value })
                          }
                          placeholder="Optional"
                          maxLength={50}
                        />
                      </div>
                    </fieldset>
                  );
                })}
              </div>
            </section>
          ) : null}

          <section className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 sm:p-5">
            <h2 className="text-base font-semibold text-white">Contact details</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Input
                label="Contact name"
                name="contactName"
                value={contactName || session?.user?.name || ""}
                onChange={(event) => setContactName(event.target.value)}
                error={fieldErrors.contactName}
                required
              />
              <Input
                label="Contact phone"
                name="contactPhone"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
                error={fieldErrors.contactPhone}
                placeholder="01XXXXXXXXX"
                required
              />
              <Input
                label="Contact email"
                name="contactEmail"
                type="email"
                value={contactEmail || session?.user?.email || ""}
                onChange={(event) => setContactEmail(event.target.value)}
                error={fieldErrors.contactEmail}
                placeholder="Optional"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Price breakdown</h2>
              <Badge tone={pricing.complete ? "green" : "amber"}>
                {pricing.complete ? "Fares published" : "Estimate"}
              </Badge>
            </div>

            {pricing.lines.length === 0 ? (
              <p className="mt-3 text-sm text-slate-400">
                Select seats to see the per-seat fare and total.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {pricing.lines.map((line, index) => (
                  <li
                    key={line.seatId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-white/5 bg-slate-950/30 px-3 py-2"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-[11px] font-semibold text-blue-200">
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm text-slate-200">
                          {line.coachCode} · seat {line.seatNumber}
                        </span>
                        <span className="block text-[11px] uppercase tracking-wide text-slate-500">
                          {line.coachType.replaceAll("_", " ")}
                        </span>
                      </span>
                    </span>
                    <span
                      className={
                        line.fare === null
                          ? "text-xs font-medium text-amber-300"
                          : "text-sm font-semibold text-white"
                      }
                    >
                      {line.fare === null ? "Fare unavailable" : `BDT ${line.fare}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <dl className="mt-4 rounded-xl bg-slate-950/50 p-3">
              <div className="flex items-center justify-between text-sm">
                <dt className="text-slate-400">Passengers</dt>
                <dd className="text-slate-200">{pricing.passengerCount}</dd>
              </div>
              <div className="mt-1 flex items-center justify-between text-sm">
                <dt className="text-slate-400">Seat subtotal</dt>
                <dd className="text-slate-200">
                  {pricing.complete ? `BDT ${pricing.total}` : "Fare unavailable"}
                </dd>
              </div>
              <div className="mt-2 flex items-end justify-between border-t border-white/10 pt-2">
                <dt className="text-sm font-medium text-slate-200">Estimated total</dt>
                <dd className="text-2xl font-semibold text-white">
                  {pricing.complete ? `BDT ${pricing.total}` : "Fare unavailable"}
                </dd>
              </div>
            </dl>

            {!pricing.complete && pricing.lines.length > 0 ? (
              <p className="mt-2 text-xs text-amber-300">
                One or more selected coaches have no available fare. Deselect
                those seats to continue; booking is disabled for this selection.
              </p>
            ) : null}
            <p className="mt-2 text-xs text-slate-500">
              No discounts or extra fees are applied here. The backend-calculated
              booking amount is authoritative.
            </p>
          </section>

          {conflict ? <Alert variant="error">{conflict}</Alert> : null}
          {submitError ? <Alert variant="error">{submitError}</Alert> : null}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              type="submit"
              loading={submitting}
              disabled={
                selectedSeatIds.length === 0 || !details.inventory || !pricing.complete
              }
              className="sm:w-auto"
            >
              {submitting ? "Creating booking…" : "Create booking"}
            </Button>
            {submitError ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => formRef.current?.requestSubmit()}
              >
                Retry
              </Button>
            ) : null}
            {pricing.lines.length > 0 ? (
              <p className="text-sm text-slate-400 sm:ml-auto">
                Estimated total{" "}
                <strong
                  className={
                    pricing.complete ? "text-base text-white" : "text-base text-amber-300"
                  }
                >
                  {pricing.complete ? `BDT ${pricing.total}` : "Fare unavailable"}
                </strong>
              </p>
            ) : null}
            <p className="text-xs text-slate-500">
              Bookings stay PENDING with seats HELD until payment is completed.
            </p>
          </div>
        </>
      ) : null}
    </form>
  );
}

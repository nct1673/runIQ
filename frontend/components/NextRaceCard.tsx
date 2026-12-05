"use client";

import { useEffect, useState } from "react";

import { EmptyPlaceholder } from "@/components/Card";
import { ClockIcon, FlagIcon, PinIcon, RunnerIcon } from "@/components/icons";
import { formatDuration, formatPace } from "@/lib/format";

interface Race {
  id: string;
  name: string;
  distance_km: number;
  race_date: string; // "YYYY-MM-DD"
  race_time: string | null; // "HH:MM:SS", local flag-off time
  location: string | null;
  status: "upcoming" | "completed";
  goal_time_s: number | null;
  priority: "A" | "B" | "C" | null;
  actual_time_s: number | null;
}

const KNOWN_DISTANCES: [number, string][] = [
  [5, "5K"],
  [10, "10K"],
  [21.0975, "Half Marathon"],
  [42.195, "Marathon"],
];

/** Common race distances get a nicer label than "21.1 km". */
function distanceLabel(km: number): string {
  const match = KNOWN_DISTANCES.find(([d]) => Math.abs(d - km) < 0.05);
  return match ? match[1] : `${km.toFixed(1)} km`;
}

interface TimeLeft {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  isPast: boolean;
}

/** Live countdown to `raceDate` ("YYYY-MM-DD") at `raceTime` ("HH:MM:SS")
 * local time -- falls back to midnight when no flag-off time is set. */
function useCountdown(raceDate: string | undefined, raceTime: string | null | undefined): TimeLeft | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!raceDate) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [raceDate]);

  if (!raceDate) return null;

  const target = new Date(`${raceDate}T${raceTime || "00:00:00"}`).getTime();
  const diff = target - now;
  const isPast = diff <= 0;
  const clamped = Math.max(0, diff);

  return {
    days: Math.floor(clamped / 86_400_000),
    hours: Math.floor(clamped / 3_600_000) % 24,
    minutes: Math.floor(clamped / 60_000) % 60,
    seconds: Math.floor(clamped / 1_000) % 60,
    isPast,
  };
}

/** Hero card: the next upcoming race only, with a live countdown, goal time and target pace. */
export default function NextRaceCard() {
  const [races, setRaces] = useState<Race[] | null>(null);

  useEffect(() => {
    fetch("/api/races")
      .then((res) => (res.ok ? res.json() : null))
      .then(setRaces)
      .catch(() => setRaces(null));
  }, []);

  // Race day itself still counts; anything dated before today is skipped even if not marked completed.
  const next = races?.filter((r) => r.status === "upcoming" && r.race_date >= localDateKey(new Date())).sort((a, b) => a.race_date.localeCompare(b.race_date))[0];

  const countdown = useCountdown(next?.race_date, next?.race_time);
  const targetPace = next && next.goal_time_s != null ? next.goal_time_s / next.distance_km : null;
  const raceDay = next ? new Date(next.race_date + "T00:00:00") : null;

  // Timeline start: the most recent race already recorded as completed on /race.
  const last = races
    ?.filter((r) => r.status === "completed" && r.race_date <= localDateKey(new Date()))
    .sort((a, b) => b.race_date.localeCompare(a.race_date))[0];

  return (
    <div
      className="relative flex flex-1 flex-col overflow-hidden rounded-2xl border border-violet/30 px-6 py-5 shadow-[0_8px_24px_rgba(0,0,0,0.2)]"
      style={{
        background:
          "radial-gradient(560px 300px at 100% 0%, rgba(255,77,141,0.2), transparent 65%), radial-gradient(560px 300px at 0% 0%, rgba(122,92,255,0.24), transparent 65%), #17143a",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-white">
          <FlagIcon className="h-3 w-3" />
          Next race{next?.priority ? ` · ${next.priority} goal` : ""}
        </span>
        <a href="/race" className="text-xs text-text-soft hover:text-text">
          Race plan &rarr;
        </a>
      </div>

      {!races ? (
        <div className="mt-6 flex-1">
          <EmptyPlaceholder label="Loading..." />
        </div>
      ) : !next || !raceDay ? (
        <div className="mt-6 flex-1">
          <EmptyPlaceholder label="No upcoming races -- add one on the Race page." />
        </div>
      ) : (
        <>
          <div className="mt-3 min-w-0">
            <div className="truncate text-2xl font-semibold tracking-tight">{next.name}</div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-text-soft">
              <span className="inline-flex items-center gap-1.5">
                <RunnerIcon className="h-3.5 w-3.5 text-text-muted" />
                {distanceLabel(next.distance_km)}
                {KNOWN_DISTANCES.some(([d]) => Math.abs(d - next.distance_km) < 0.05)
                  ? ` · ${next.distance_km.toFixed(1)} km`
                  : ""}
              </span>
              {next.location && (
                <span className="inline-flex items-center gap-1.5">
                  <PinIcon className="h-3.5 w-3.5 text-text-muted" />
                  {next.location}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="h-3.5 w-3.5 text-text-muted" />
                {raceDay.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                {next.race_time
                  ? ` · ${new Date(`2000-01-01T${next.race_time}`).toLocaleTimeString(undefined, {
                      hour: "numeric",
                      minute: "2-digit",
                    })}`
                  : ""}
              </span>
            </div>
          </div>

          <div className="mt-auto flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-5">
            {countdown && !countdown.isPast ? (
              <div className="flex items-baseline gap-1.5">
                <span className="text-[64px] font-semibold leading-none tracking-tighter text-white">
                  {countdown.days}
                </span>
                <span className="text-base text-text-soft">{countdown.days === 1 ? "day" : "days"}</span>
                <span className="ml-2.5 text-[13px] text-text-muted">
                  {countdown.hours}h {String(countdown.minutes).padStart(2, "0")}m to gun time
                </span>
              </div>
            ) : (
              <div className="rounded-xl bg-brand-soft px-4 py-3 text-lg font-semibold text-brand">
                Race day is here
              </div>
            )}

            {next.goal_time_s != null && (
              <div className="flex gap-8 text-right">
                <div>
                  <div className="mb-1 text-[11px] uppercase tracking-wider text-text-muted">Goal time</div>
                  <div className="text-2xl font-semibold">{formatDuration(next.goal_time_s)}</div>
                </div>
                {targetPace != null && (
                  <div>
                    <div className="mb-1 text-[11px] uppercase tracking-wider text-text-muted">Target pace</div>
                    <div className="text-2xl font-semibold">{formatPace(targetPace)}</div>
                  </div>
                )}
              </div>
            )}
          </div>

          {last && next && <RaceProgress last={last} next={next} />}
        </>
      )}
    </div>
  );
}

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const shortDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** From the last recorded race to the next one, with a "Today" marker at the
 * share of that stretch already gone. Only rendered when a completed race exists. */
function RaceProgress({ last, next }: { last: Race; next: Race }) {
  const start = new Date(last.race_date + "T00:00:00").getTime();
  const end = new Date(`${next.race_date}T${next.race_time || "00:00:00"}`).getTime();
  if (end <= start) return null;
  const pct = Math.min(100, Math.max(0, ((Date.now() - start) / (end - start)) * 100));

  return (
    <div className="pt-5">
      <div className="relative mx-2.5 mt-5 h-5">
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-white/10" />
        <div
          className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-[linear-gradient(90deg,#a27bff,#ff4d8d)]"
          style={{ width: `${pct}%` }}
        />
        <span className="absolute left-0 top-1/2 grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#b6f35a] text-[10px]">
          🏆
        </span>
        <span className="absolute left-full top-1/2 grid h-5 w-5 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#ff4d8d] text-white">
          <FlagIcon className="h-2.5 w-2.5" />
        </span>
        <span
          className="absolute top-1/2 h-4 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-white"
          style={{ left: `${pct}%` }}
        >
          <b className="absolute -top-4 left-1/2 -translate-x-1/2 text-[11px] font-bold text-white">Today</b>
        </span>
      </div>
      <div className="mt-2 flex justify-between gap-4 text-xs">
        <div className="min-w-0">
          <div className="truncate font-semibold text-text">{last.name}</div>
          <div className="text-text-muted">
            {shortDate(last.race_date)}
            {last.actual_time_s != null ? ` · ${formatDuration(last.actual_time_s)}` : ""}
          </div>
        </div>
        <div className="min-w-0 text-right">
          <div className="truncate font-semibold text-text">{next.name}</div>
          <div className="text-text-muted">{shortDate(next.race_date)}</div>
        </div>
      </div>
    </div>
  );
}

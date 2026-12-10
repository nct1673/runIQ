"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import TrainingPlanDrawer from "./TrainingPlanDrawer";
import "./calendar.css";
import type { Race } from "@/components/race/types";
import { DEFAULT_PLAN_TYPE, PLAN_TYPES } from "@/lib/planTypes";

export interface PlannedRun {
  id: string;
  planned_date: string; // YYYY-MM-DD
  run_type: string;
  distance_km: number;
  notes: string | null;
}
interface RunRow {
  started_at: string; // naive local ISO
  distance_km: number;
  activity_name?: string | null;
}

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const LONG_RUN_KM = 12; // same cut-off the activities page uses for "Long run"
const RACE_RGB = "255,77,141";
const LONG_RGB = "162,123,255";
const EASY_RGB = "56,214,255";

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const mondayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmtKm = (km: number) => (km % 1 === 0 ? String(km) : km.toFixed(1));

type DayRuns = { km: number; count: number; name: string | null };

/** Month calendar (design: runIQ_draft/calendar.html): runs by day tinted by distance, races, planned
 * runs, weekly totals against a target, and a dialog to plan one or more sessions on a day.
 * Data is loaded by the server page; plans are saved via /api/planned-runs and the page refreshed. */
export default function CalendarView({
  runs,
  races,
  plans,
}: {
  runs: RunRow[];
  races: Race[];
  plans: PlannedRun[];
}) {
  const router = useRouter();
  const today = new Date();
  const todayKey = key(today);
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [dialogDay, setDialogDay] = useState<string | null>(null);
  const [type, setType] = useState(DEFAULT_PLAN_TYPE);
  const [km, setKm] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const runsByDay = new Map<string, DayRuns>();
  for (const r of runs) {
    const k = r.started_at.slice(0, 10);
    const prev = runsByDay.get(k);
    runsByDay.set(k, {
      km: (prev?.km ?? 0) + r.distance_km,
      count: (prev?.count ?? 0) + 1,
      name: prev?.name ?? r.activity_name ?? null,
    });
  }
  const racesByDay = new Map(races.map((r) => [r.race_date, r]));
  const plansByDay = new Map<string, PlannedRun[]>();
  for (const p of plans) plansByDay.set(p.planned_date, [...(plansByDay.get(p.planned_date) ?? []), p]);

  // ---- month grid ---------------------------------------------------------
  const year = month.getFullYear();
  const mon = month.getMonth();
  const total = new Date(year, mon + 1, 0).getDate();
  const offset = (month.getDay() + 6) % 7; // Monday first
  const days: (Date | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: total }, (_, i) => new Date(year, mon, i + 1)),
  ];
  while (days.length % 7) days.push(null);
  const weeks = Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  const monthDays = days.filter((d): d is Date => d !== null);

  // ---- month stats ----------------------------------------------------------
  const monthRuns = monthDays.flatMap((d) => {
    const r = runsByDay.get(key(d));
    return r ? [{ date: d, ...r }] : [];
  });
  const monthKm = monthRuns.reduce((s, r) => s + r.km, 0);
  const runCount = monthRuns.reduce((s, r) => s + r.count, 0);
  const longest = monthRuns.reduce<(typeof monthRuns)[number] | null>((m, r) => (!m || r.km > m.km ? r : m), null);
  const isCurrentMonth = year === today.getFullYear() && mon === today.getMonth();
  const monthIsPast = new Date(year, mon + 1, 1) <= today;
  const elapsed = monthIsPast ? total : isCurrentMonth ? today.getDate() : 0;
  const prevMonth = new Date(year, mon - 1, 1);
  const prevKm = runs.reduce((s, r) => {
    const d = new Date(r.started_at);
    return d.getFullYear() === prevMonth.getFullYear() && d.getMonth() === prevMonth.getMonth() ? s + r.distance_km : s;
  }, 0);

  // ---- weekday header: how often you ran on each weekday so far this month ----
  const freq = WEEKDAYS.map((_, i) => {
    const ds = monthDays.filter((d) => (d.getDay() + 6) % 7 === i && key(d) <= todayKey);
    return { ran: ds.filter((d) => runsByDay.has(key(d))).length, of: ds.length };
  });
  const todayCol = isCurrentMonth ? (today.getDay() + 6) % 7 : -1;

  // ---- weekly target: average of the 4 full weeks before this one, nearest 5 km ----
  const thisMonday = mondayOf(today);
  const weekKm = (monday: Date) =>
    Array.from({ length: 7 }, (_, i) => runsByDay.get(key(addDays(monday, i)))?.km ?? 0).reduce((a, b) => a + b, 0);
  const avg4 = [1, 2, 3, 4].reduce((s, n) => s + weekKm(addDays(thisMonday, -7 * n)), 0) / 4;
  const targetKm = avg4 > 0 ? Math.max(10, Math.round(avg4 / 5) * 5) : 0;

  // ---- saving plans ---------------------------------------------------------
  async function call(url: string, init: RequestInit, failure: string): Promise<boolean> {
    setError(null);
    try {
      const res = await fetch(url, init);
      if (!res.ok) throw new Error(await res.text());
      router.refresh();
      return true;
    } catch (err) {
      setError(`${failure}: ${(err as Error).message}`);
      return false;
    }
  }
  async function savePlan(dayKey: string) {
    const ok = await call(
      "/api/planned-runs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planned_date: dayKey, run_type: type, distance_km: Number(km), notes: notes.trim() || null }),
      },
      "Couldn't save plan",
    );
    if (ok) {
      setKm("");
      setNotes("");
    }
  }
  const removePlan = (id: string) => call(`/api/planned-runs/${id}`, { method: "DELETE" }, "Couldn't remove plan");
  const openDialog = (dayKey: string) => {
    setError(null);
    setDialogDay(dayKey);
  };
  const step = (delta: number) => setMonth(new Date(year, mon + delta, 1));

  // ---- cells ----------------------------------------------------------------
  function dayCell(date: Date | null, i: number, w: number) {
    if (!date) return <div key={`blank-${w}-${i}`} className="d blank" />;
    const k = key(date);
    const run = runsByDay.get(k);
    const race = racesByDay.get(k);
    const dayPlans = plansByDay.get(k) ?? [];
    const isToday = k === todayKey;
    const canPlan = k >= todayKey;
    const cls = ["d"];
    let style: React.CSSProperties | undefined;
    let body: React.ReactNode;

    if (run || race) {
      const rgb = race ? RACE_RGB : run && run.km >= LONG_RUN_KM ? LONG_RGB : EASY_RGB;
      const shown = run?.km ?? race?.distance_km ?? 0;
      const a = Math.min(0.55, 0.1 + (shown / 21.3) * 0.45);
      cls.push("run");
      if (race) cls.push("race");
      style = { "--rgb": rgb, "--a": a } as React.CSSProperties;
      body = (
        <>
          <div className="n">
            <span>{isToday ? <b>{date.getDate()}</b> : date.getDate()}</span>
            {race && <span className="tag" style={{ background: "var(--pink)", color: "#fff" }}>RACE</span>}
          </div>
          {race && <div className="rn">⚑ {race.name}</div>}
          <div className="km">
            {run ? run.km.toFixed(1) : fmtKm(race?.distance_km ?? 0)}
            <em>km</em>
          </div>
          <div className="ty">
            {!race && <i />}
            <span>
              {race ? (run ? "Race day" : "Planned race") : run && run.km >= LONG_RUN_KM ? "Long run" : "Easy"}
              {run && run.count > 1 ? ` · ${run.count} runs` : ""}
            </span>
          </div>
          <span className="dbar" style={{ width: `${Math.min(100, (shown / 21.3) * 100)}%` }} />
        </>
      );
    } else if (dayPlans.length > 0) {
      cls.push("planned");
      body = (
        <>
          <div className="n">
            <span>{isToday ? <b>{date.getDate()}</b> : date.getDate()}</span>
            <span className="tag" style={{ background: "rgba(162,123,255,.18)", color: "#C9B6FF" }}>PLAN</span>
          </div>
          <div className="pl" title={dayPlans.map((p) => `${p.run_type} ${fmtKm(p.distance_km)} km${p.notes ? `\n${p.notes}` : ""}`).join("\n\n")}>
            {dayPlans[0].run_type} {fmtKm(dayPlans[0].distance_km)} km
          </div>
          {dayPlans.length > 1 && <div className="pm">+{dayPlans.length - 1} more session{dayPlans.length > 2 ? "s" : ""}</div>}
        </>
      );
    } else if (canPlan) {
      cls.push("fut");
      body = (
        <>
          <div className="n">
            <span>{isToday ? <b>{date.getDate()}</b> : date.getDate()}</span>
            {isToday && <span style={{ fontSize: 11, color: "#fff" }}>Today</span>}
          </div>
          <div className="plan">
            <b>+</b>Plan
          </div>
        </>
      );
    } else {
      cls.push("rest");
      body = (
        <>
          <div className="n"><span>{date.getDate()}</span></div>
          <div className="rl">Rest</div>
        </>
      );
    }
    if (isToday) cls.push("today");

    const label = `${date.toDateString()}`;
    return canPlan ? (
      <button key={k} type="button" className={cls.join(" ")} style={style} onClick={() => openDialog(k)} aria-label={`Plan ${label}`}>
        {body}
      </button>
    ) : (
      <div key={k} className={cls.join(" ")} style={style}>
        {body}
      </div>
    );
  }

  function weekCell(week: (Date | null)[], w: number) {
    const real = week.filter((d): d is Date => d !== null);
    const first = real[0];
    const doneKm = real.reduce((s, d) => s + (runsByDay.get(key(d))?.km ?? 0), 0);
    const n = real.reduce((s, d) => s + (runsByDay.get(key(d))?.count ?? 0), 0);
    // a day's first N plans count as done when N runs were logged that day
    const plannedKm = real.reduce(
      (s, d) =>
        (plansByDay.get(key(d)) ?? []).slice(runsByDay.get(key(d))?.count ?? 0).reduce((t, p) => t + p.distance_km, s),
      0,
    );
    const isFuture = key(first) > todayKey;
    const isCurrent = real.some((d) => key(d) === todayKey);
    if (isFuture && n === 0 && plannedKm === 0) {
      return (
        <div key={`wk-${w}`} className="wk fut">
          <small>Next week</small>
          <b style={{ color: "var(--tx3)" }}>–</b>
          <div className="s">Nothing planned</div>
        </div>
      );
    }
    return (
      <div key={`wk-${w}`} className={"wk" + (isCurrent ? " cur" : "")}>
        <small>{isCurrent ? "This week" : isFuture ? "Planned" : "Week"}</small>
        <b>
          {isFuture ? fmtKm(plannedKm) : doneKm.toFixed(1)}
          <em>{!isFuture && isCurrent && targetKm > 0 ? `/ ${targetKm} km` : "km"}</em>
        </b>
        <div className="s">
          {isFuture ? "planned" : `${n} run${n === 1 ? "" : "s"}`}
          {!isFuture && plannedKm > 0 ? ` · +${fmtKm(plannedKm)} km planned` : ""}
        </div>
        {!isFuture && targetKm > 0 && (
          <div className="pb"><i style={{ width: `${Math.min(100, (doneKm / targetKm) * 100)}%` }} /></div>
        )}
      </div>
    );
  }

  const dialogPlans = dialogDay ? (plansByDay.get(dialogDay) ?? []) : [];
  const dialogLabel = dialogDay
    ? new Date(dialogDay + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
    : "";

  return (
    <div className="cal-root mx-auto max-w-[1400px]">
      <div className="mb-5 flex items-end justify-between">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--tx3)]">Training</div>
          <h1 className="mt-1 text-[28px] font-semibold tracking-[-0.02em]">Calendar</h1>
          <div className="mt-1 text-sm text-[var(--tx2)]">Every run and race by day. Plan the days ahead.</div>
        </div>
        <button type="button" className="btnp" onClick={() => setPlanDrawerOpen(true)}>＋ Add training plan</button>
      </div>

      <section className="card mbar">
        <div className="mnav">
          <button type="button" className="nb" aria-label="Previous month" onClick={() => step(-1)}>‹</button>
          <b>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</b>
          <button type="button" className="nb" aria-label="Next month" onClick={() => step(1)}>›</button>
        </div>
        <button type="button" className="today-btn" onClick={() => setMonth(new Date(today.getFullYear(), today.getMonth(), 1))}>Today</button>
        <div className="mk">
          <div>
            <small>Distance</small>
            <b>{monthKm.toFixed(1)}<em>km</em></b>
            {prevKm > 0 && <span>vs {prevKm.toFixed(1)} in {prevMonth.toLocaleDateString("en-US", { month: "short" })}</span>}
          </div>
          <div>
            <small>Runs</small>
            <b>{runCount}</b>
            <span style={{ color: "var(--tx3)" }}>{isCurrentMonth ? `${today.getDate()} days in` : `${total} days`}</span>
          </div>
          <div>
            <small>Longest</small>
            <b>{longest ? longest.km.toFixed(1) : "–"}{longest && <em>km</em>}</b>
            {longest && (
              <span style={{ color: "#FF8FB8" }}>
                {racesByDay.get(key(longest.date))?.name ?? longest.name ?? longest.date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
            )}
          </div>
          <div>
            <small>Active days</small>
            <b>{monthRuns.length}<em>/ {elapsed}</em></b>
            {elapsed > 0 && <span>{Math.round((monthRuns.length / elapsed) * 100)}% consistency</span>}
          </div>
        </div>
      </section>

      <section className="card cal">
        <div className="head">
          {WEEKDAYS.map((name, i) => (
            <div
              key={name}
              className={(i > 4 ? "we " : "") + (i === todayCol ? "tod" : "")}
              style={{ "--hc": i === todayCol ? "#fff" : i > 4 ? "#A27BFF" : "#38D6FF", "--p": `${freq[i].of ? Math.round((freq[i].ran / freq[i].of) * 100) : 0}%` } as React.CSSProperties}
            >
              <b>{name}</b>
              <i><u />{freq[i].ran}/{freq[i].of}</i>
            </div>
          ))}
          <div className="wkh" style={{ "--hc": "linear-gradient(90deg,#A27BFF,#FF4D8D)" } as React.CSSProperties}>
            <b>WEEK</b>
            <i style={{ color: "#C9B6FF" }}>Σ km</i>
          </div>
        </div>
        {weeks.map((week, w) => (
          <div key={w} className="row">
            {week.map((date, i) => dayCell(date, i, w))}
            {weekCell(week, w)}
          </div>
        ))}
        <div className="legend">
          <span><i style={{ background: "#38D6FF" }} />Easy</span>
          <span><i style={{ background: "#A27BFF" }} />Long run</span>
          <span><i style={{ background: "#FF4D8D" }} />Race</span>
          <span><i style={{ border: "1.5px dashed rgba(162,123,255,.7)" }} />Planned</span>
          <span><i style={{ border: "1.5px solid #fff" }} />Today</span>
          <div className="scale">
            <span style={{ marginRight: 6 }}>Shorter</span>
            {[0.12, 0.24, 0.38, 0.55].map((a) => (
              <i key={a} style={{ background: `rgba(56,214,255,${a})` }} />
            ))}
            <span style={{ marginLeft: 6 }}>Longer</span>
          </div>
        </div>
      </section>

      {planDrawerOpen && <TrainingPlanDrawer races={races} today={todayKey} onClose={() => setPlanDrawerOpen(false)} />}

      {dialogDay && (
        <div className="ov" onClick={() => setDialogDay(null)}>
          <div className="card dlg" role="dialog" aria-label={`Plan ${dialogLabel}`} onClick={(e) => e.stopPropagation()}>
            <h2>{dialogLabel}</h2>
            <div className="sub">Plan one or more sessions for this day.</div>

            {dialogPlans.map((p) => (
              <div key={p.id} className="item">
                <div>
                  <b>{p.run_type} · {fmtKm(p.distance_km)} km</b>
                  {p.notes && <p>{p.notes}</p>}
                </div>
                <button type="button" className="x" aria-label="Remove planned run" onClick={() => removePlan(p.id)}>✕</button>
              </div>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                savePlan(dialogDay);
              }}
            >
              <label htmlFor="plan-type">Type</label>
              <select id="plan-type" value={type} onChange={(e) => setType(e.target.value)}>
                {PLAN_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <label htmlFor="plan-km">Distance (km)</label>
              <input id="plan-km" type="number" min="0.1" max="500" step="0.1" required placeholder="km" value={km} onChange={(e) => setKm(e.target.value)} />
              <label htmlFor="plan-notes">Notes</label>
              <textarea id="plan-notes" rows={4} maxLength={2000} placeholder="Workout details, one per line" value={notes} onChange={(e) => setNotes(e.target.value)} />
              {error && <div className="err">{error}</div>}
              <div className="acts">
                <button type="button" className="ghost" onClick={() => setDialogDay(null)}>Close</button>
                <button type="submit" className="btnp">{dialogPlans.length > 0 ? "Add another" : "Add plan"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

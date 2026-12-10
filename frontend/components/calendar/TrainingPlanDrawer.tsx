"use client";

import { useState } from "react";

import DatePicker from "@/components/DatePicker";
import { CloseIcon } from "@/components/icons";
import { DISTANCES, Field, fieldClass, presetOf, segClass } from "@/components/race/RaceDrawer";
import type { Race } from "@/components/race/types";
import { formatDuration, parseDurationInput } from "@/lib/format";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LEVELS = [
  { value: "beginner", label: "Beginner", sub: "under 1 year" },
  { value: "intermediate", label: "Intermediate", sub: "1–3 years" },
  { value: "advanced", label: "Advanced", sub: "3+ years" },
] as const;

/** The answers the plan generator will receive. */
export interface TrainingPlanRequest {
  race_id: string | null;
  distance_km: number;
  race_date: string; // "YYYY-MM-DD"
  start_date: string;
  goal_time_s: number | null; // null = just finish
  level: (typeof LEVELS)[number]["value"];
  training_days: string[]; // subset of DAYS
  long_run_day: string;
  weekly_km: number; // approximate, as told by the runner
  notes: string;
}

/** Side drawer with the questions asked before generating a plan. Native modal dialog: Escape and focus come free. */
export default function TrainingPlanDrawer({
  races,
  today,
  onClose,
}: {
  races: Race[];
  today: string; // "YYYY-MM-DD"
  onClose: () => void;
}) {
  const upcoming = races.filter((r) => r.status === "upcoming" && r.race_date > today);
  const [raceId, setRaceId] = useState("");
  const [preset, setPreset] = useState("");
  const [distance, setDistance] = useState("");
  const [raceDate, setRaceDate] = useState("");
  const [startDate, setStartDate] = useState(today);
  const [goal, setGoal] = useState<"finish" | "time">("finish");
  const [goalTime, setGoalTime] = useState("");
  const [level, setLevel] = useState<TrainingPlanRequest["level"] | "">("");
  const [days, setDays] = useState<string[]>([]);
  const [longDay, setLongDay] = useState("");
  const [weeklyKm, setWeeklyKm] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [request, setRequest] = useState<TrainingPlanRequest | null>(null);

  function pickRace(id: string) {
    setRaceId(id);
    const race = upcoming.find((r) => r.id === id);
    if (!race) return;
    setPreset(presetOf(String(race.distance_km)));
    setDistance(String(race.distance_km));
    setRaceDate(race.race_date);
    setGoal(race.goal_time_s != null ? "time" : "finish");
    setGoalTime(race.goal_time_s != null ? formatDuration(race.goal_time_s) : "");
  }

  function toggleDay(day: string) {
    const next = DAYS.filter((d) => (d === day ? !days.includes(d) : days.includes(d)));
    setDays(next);
    if (!next.includes(longDay)) setLongDay("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRequest(null);
    const km = Number(distance);
    const goalS = goalTime.includes(":") ? parseDurationInput(goalTime) : null;

    if (!(km > 0)) return setError("Pick a distance (or enter a custom one).");
    if (!startDate || startDate < today) return setError("Start date must be today or later.");
    if (!raceDate) return setError("Race date is required.");
    if (raceDate <= startDate) return setError("Race date must be after the start date.");
    if (goal === "time" && !goalS) return setError('Goal time must look like "1:45:00" or "45:00".');
    if (!level) return setError("Pick your running experience.");
    if (days.length < 2) return setError("Pick at least 2 training days.");
    if (!longDay) return setError("Pick your long run day.");
    if (!weeklyKm || !(Number(weeklyKm) >= 0)) return setError("Enter your approximate km per week (0 if not running yet).");

    setError(null);
    setRequest({
      race_id: raceId || null,
      distance_km: km,
      race_date: raceDate,
      start_date: startDate,
      goal_time_s: goal === "time" ? goalS : null,
      level,
      training_days: days,
      long_run_day: longDay,
      weekly_km: Number(weeklyKm),
      notes: notes.trim(),
    });
  }

  return (
    <dialog
      ref={(el) => el?.showModal()}
      onClose={onClose}
      // Only a backdrop click targets the dialog itself; the panel content covers the rest.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-label="Add training plan"
      className="m-0 ml-auto h-full max-h-none w-full max-w-[560px] border-l border-border-strong bg-[#13122a] p-0 text-text shadow-[-30px_0_60px_rgba(0,0,0,0.4)] backdrop:bg-[rgba(5,4,14,0.66)] backdrop:backdrop-blur-[2px]"
    >
      <form onSubmit={handleSubmit} onChange={() => setRequest(null)} noValidate className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-border px-7 py-6">
          <div>
            <b className="text-xl font-semibold">Add training plan</b>
            <span className="mt-[3px] block text-[12.5px] text-text-muted">
              Answer a few questions so the plan fits you.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-[34px] w-[34px] place-items-center rounded-[9px] border border-border text-text-muted hover:text-text"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-7 py-[22px]">
          {upcoming.length > 0 && (
            <Field label="Which race?" optional>
              <select
                aria-label="Race"
                className={fieldClass + " [color-scheme:dark]"}
                value={raceId}
                onChange={(e) => pickRace(e.target.value)}
              >
                <option value="">Not in my race list</option>
                {upcoming.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {r.race_date}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Distance">
            <div className="grid grid-cols-5 gap-1.5">
              {[...DISTANCES, { value: "custom", label: "Custom", sub: undefined }].map((d) => (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={preset === d.value}
                  onClick={() => {
                    setPreset(d.value);
                    setDistance(d.value === "custom" ? "" : d.value);
                  }}
                  className={segClass(preset === d.value) + " h-11 leading-tight"}
                >
                  {d.label}
                  {d.sub && <small className="block text-[10.5px] font-normal text-text-muted">{d.sub}</small>}
                </button>
              ))}
            </div>
            {preset === "custom" && (
              <input
                type="number"
                step="any"
                min="0"
                aria-label="Distance in km"
                className={fieldClass + " mt-2"}
                placeholder="Distance in km, e.g. 15.3"
                value={distance}
                onChange={(e) => setDistance(e.target.value)}
              />
            )}
          </Field>

          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Start training">
              <DatePicker variant="drawer" value={startDate} onChange={setStartDate} />
            </Field>
            <Field label="Race date">
              <DatePicker variant="drawer" value={raceDate} onChange={setRaceDate} />
            </Field>
          </div>

          <Field label="Your target">
            <div className="grid grid-cols-2 gap-1.5">
              {(["finish", "time"] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={goal === g}
                  onClick={() => setGoal(g)}
                  className={segClass(goal === g) + " h-11"}
                >
                  {g === "finish" ? "Just finish" : "Target time"}
                </button>
              ))}
            </div>
            {goal === "time" && (
              <input
                aria-label="Target time"
                className={fieldClass + " mt-2"}
                placeholder="e.g. 2:10:00"
                value={goalTime}
                onChange={(e) => setGoalTime(e.target.value)}
              />
            )}
          </Field>

          <Field label="Running experience">
            <div className="grid grid-cols-3 gap-1.5">
              {LEVELS.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  aria-pressed={level === l.value}
                  onClick={() => setLevel(l.value)}
                  className={segClass(level === l.value) + " h-12 leading-tight"}
                >
                  {l.label}
                  <small className="block text-[10.5px] font-normal text-text-muted">{l.sub}</small>
                </button>
              ))}
            </div>
          </Field>

          <Field label="Which days can you run?">
            <div className="grid grid-cols-7 gap-1.5">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={days.includes(d)}
                  onClick={() => toggleDay(d)}
                  className={segClass(days.includes(d)) + " h-11"}
                >
                  {d}
                </button>
              ))}
            </div>
          </Field>

          <div className="grid grid-cols-2 gap-3.5">
            <Field label="Long run day">
              <select
                aria-label="Long run day"
                className={fieldClass + " [color-scheme:dark]"}
                value={longDay}
                onChange={(e) => setLongDay(e.target.value)}
              >
                <option value="">{days.length ? "Choose a day" : "Pick run days first"}</option>
                {days.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Approximate km per week">
              <input
                type="number"
                step="any"
                min="0"
                aria-label="Approximate km per week"
                required
                className={fieldClass}
                placeholder="e.g. 30"
                value={weeklyKm}
                onChange={(e) => setWeeklyKm(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Injuries or anything else" optional>
            <textarea
              rows={3}
              maxLength={500}
              aria-label="Injuries or anything else"
              className={fieldClass + " h-auto resize-none py-3"}
              placeholder="e.g. sore left knee, no early mornings, I swim on Fridays"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>

          {error && <p role="alert" className="text-sm text-negative">{error}</p>}
          {request && !error && (
            <p role="status" className="text-sm text-text-soft">
              Answers are complete. Plan generation is not connected yet.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2.5 border-t border-border px-7 py-[18px]">
          <button
            type="button"
            onClick={onClose}
            className="h-[42px] rounded-[11px] border border-border-strong px-[18px] text-[13.5px] text-text-soft hover:text-text"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-[42px] rounded-[11px] bg-[linear-gradient(135deg,#a27bff,#ff4d8d)] px-4 text-[13.5px] font-semibold text-white"
          >
            Generate plan
          </button>
        </div>
      </form>
    </dialog>
  );
}

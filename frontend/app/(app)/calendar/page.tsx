import { headers } from "next/headers";

import CalendarView, { type PlannedRun } from "@/components/calendar/CalendarView";
import type { Race } from "@/components/race/types";
import type { Activity } from "@/lib/activities";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function getJson<T>(path: string): Promise<T[]> {
  const cookie = (await headers()).get("cookie") ?? "";
  const res = await fetch(`${API_URL}${path}`, { headers: { cookie }, cache: "no-store" });
  return res.ok ? res.json() : [];
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export default async function CalendarPage() {
  const now = new Date();
  const start = isoDay(new Date(now.getFullYear(), now.getMonth() - 6, 1));
  const end = isoDay(new Date(now.getFullYear(), now.getMonth() + 12, 0));
  const [runs, races, plans] = await Promise.all([
    getJson<Activity>("/api/activities"),
    getJson<Race>("/api/races"),
    getJson<PlannedRun>(`/api/planned-runs?start=${start}&end=${end}`),
  ]);
  return <CalendarView runs={runs} races={races} plans={plans} />;
}

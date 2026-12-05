import { FlatCompat } from "@eslint/eslintrc";

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

// Baseline: files that already use useEffect. Remove entries as they are refactored.
const USE_EFFECT_BASELINE = [
  "app/(app)/activities/page.tsx",
  "app/(app)/analytics/page.tsx",
  "app/(app)/coach/page.tsx",
  "app/(app)/dashboard/page.tsx",
  "app/(app)/profile/page.tsx",
  "app/(app)/race/page.tsx",
  "app/(app)/video-analysis/page.tsx",
  "components/analytics/AnalyticsTabs.tsx",
  "components/analytics/MileageCard.tsx",
  "components/analytics/weather/useWeatherImpact.ts",
  "components/DatePicker.tsx",
  "components/NextRaceCard.tsx",
  "components/PersonalRecordsCard.tsx",
  "components/profile/BodyMetrics.tsx",
  "components/race/RaceDrawer.tsx",
  "components/TypeSplitCard.tsx",
  "components/video-analysis/VideoPlayer.tsx",
  "components/video-analysis/VideoWorkspace.tsx",
  "components/WeekStripCard.tsx",
];

const USE_EFFECT = {
  name: "react",
  importNames: ["useEffect"],
  message:
    "useEffect is banned in new code (agents misuse it): fetch in server components, derive state during render, use event handlers.",
};

// Layering: lib/ (bottom) <- components/ <- app/ (routes). Never import upward.
const up = (layers) =>
  layers.map((l) => ({ group: [`@/${l}`, `@/${l}/*`], message: `Layering: this layer must not import from ${l}/.` }));

const rule = ({ effect, forbidden }) => ({
  "no-restricted-imports": ["error", { paths: effect ? [USE_EFFECT] : [], patterns: up(forbidden) }],
});

const layers = [
  { files: ["lib/**/*.{ts,tsx}"], forbidden: ["components", "app"] },
  { files: ["components/**/*.{ts,tsx}"], forbidden: ["app"] },
  { files: ["app/**/*.{ts,tsx}"], forbidden: [] },
];

const config = [
  { ignores: [".next/**", "node_modules/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  ...layers.map((l) => ({ files: l.files, rules: rule({ effect: true, forbidden: l.forbidden }) })),
  ...layers.map((l) => ({
    files: USE_EFFECT_BASELINE.filter((f) => l.files.some((g) => f.startsWith(g.split("/")[0] + "/"))),
    rules: rule({ effect: false, forbidden: l.forbidden }),
  })).filter((c) => c.files.length),
];
export default config;

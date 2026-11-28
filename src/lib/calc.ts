import type { Activity, FoodLog, LiftSet, PhaseType, Profile, Sex, WeighIn, Workout } from "./types";
import { addDays, daysBetween } from "./dates";

/* ---------- Targets (Use case 1) ---------- */

export const ACTIVITY_FACTORS: Record<Activity, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very: 1.725,
  extra: 1.9,
};

export const ACTIVITY_LABELS: Record<Activity, string> = {
  sedentary: "Sedentary (desk job, little walking)",
  light: "Lightly active",
  moderate: "Moderately active",
  very: "Very active",
  extra: "Extremely active (physical job)",
};

export const DEFAULT_RATE: Record<PhaseType, number> = { bulk: 0.5, cut: -1, maintain: 0 };

/** Mifflin-St Jeor BMR in kcal/day. */
export function bmr(sex: Sex, weightLb: number, heightIn: number, age: number): number {
  const kg = weightLb * 0.45359237;
  const cm = heightIn * 2.54;
  return 10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161);
}

export function maintenanceCalories(sex: Sex, weightLb: number, heightIn: number, age: number, activity: Activity) {
  return bmr(sex, weightLb, heightIn, age) * ACTIVITY_FACTORS[activity];
}

export interface Targets {
  calorie_target: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

/** Calorie and macro targets. 1 lb of bodyweight change ≈ 3,500 kcal. */
export function computeTargets(input: {
  sex: Sex;
  weightLb: number;
  heightIn: number;
  age: number;
  activity: Activity;
  phase: PhaseType;
  targetRate: number;
}): Targets {
  const tdee = maintenanceCalories(input.sex, input.weightLb, input.heightIn, input.age, input.activity);
  const calories = Math.max(1200, Math.round((tdee + (input.targetRate * 3500) / 7) / 10) * 10);
  return macrosFor(calories, input.weightLb, input.phase);
}

/** Protein 1.0 g/lb on a cut (protects muscle), 0.8 g/lb otherwise; fat 25% of calories; carbs fill the rest. */
export function macrosFor(calories: number, weightLb: number, phase: PhaseType): Targets {
  const protein = Math.round(weightLb * (phase === "cut" ? 1.0 : 0.8));
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  return { calorie_target: calories, protein_g: protein, carbs_g: carbs, fat_g: fat };
}

/* ---------- Food totals (Use case 2) ---------- */

export interface Totals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export function totals(logs: Pick<FoodLog, "calories" | "protein" | "carbs" | "fat" | "servings">[]): Totals {
  return logs.reduce(
    (t, l) => ({
      calories: t.calories + l.calories * l.servings,
      protein: t.protein + l.protein * l.servings,
      carbs: t.carbs + l.carbs * l.servings,
      fat: t.fat + l.fat * l.servings,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

/** Tag a meal pre- or post-workout if it was eaten within `windowMin` minutes before a session starts or after it ends. */
export function timingTag(loggedAt: string, workouts: Pick<Workout, "start_time" | "end_time">[], windowMin = 120): "pre" | "post" | null {
  const t = new Date(loggedAt).getTime();
  const w = windowMin * 60000;
  for (const wo of workouts) {
    const s = new Date(wo.start_time).getTime();
    const e = new Date(wo.end_time).getTime();
    if (t <= s && s - t <= w) return "pre";
    if (t >= e && t - e <= w) return "post";
  }
  return null;
}

/* ---------- Lifting (Use case 3) ---------- */

/** Epley estimated one-rep max. */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0;
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

/** Calories burned for a lifting session: 3.5 METs (moderate resistance training, Compendium of Physical Activities). */
export function liftingCalories(minutes: number, weightLb: number): number {
  const kg = weightLb * 0.45359237;
  return Math.round((3.5 * 3.5 * kg * minutes) / 200);
}

/** IDs of sets that set a new best e1RM for their exercise, given all sets in chronological workout order. */
export function findPRs(sets: LiftSet[], workoutsById: Map<string, Pick<Workout, "start_time">>): Set<string> {
  const ordered = [...sets].sort(
    (a, b) =>
      new Date(workoutsById.get(a.workout_id)?.start_time ?? 0).getTime() -
      new Date(workoutsById.get(b.workout_id)?.start_time ?? 0).getTime(),
  );
  const best = new Map<string, number>();
  const prs = new Set<string>();
  for (const s of ordered) {
    const prev = best.get(s.exercise);
    if (prev === undefined || s.e1rm > prev) {
      if (prev !== undefined) prs.add(s.id);
      best.set(s.exercise, s.e1rm);
    }
  }
  return prs;
}

/* ---------- Smart bodyweight trend (Use case 4) ---------- */

export interface TrendPoint {
  date: string;
  weight: number;
  trend: number;
}

/**
 * Exponentially weighted moving average of daily weigh-ins.
 * Each new weigh-in moves the trend 10% of the way toward the scale reading (per day elapsed),
 * which filters out water/sodium/glycogen swings.
 */
export function weightTrend(weighIns: Pick<WeighIn, "weigh_date" | "weight">[], alpha = 0.1): TrendPoint[] {
  const sorted = [...weighIns].sort((a, b) => a.weigh_date.localeCompare(b.weigh_date));
  const out: TrendPoint[] = [];
  let trend: number | null = null;
  let lastDate: string | null = null;
  for (const w of sorted) {
    if (trend === null || lastDate === null) {
      trend = w.weight;
    } else {
      const gap = Math.max(1, daysBetween(lastDate, w.weigh_date));
      const a = 1 - Math.pow(1 - alpha, gap);
      trend = trend + a * (w.weight - trend);
    }
    lastDate = w.weigh_date;
    out.push({ date: w.weigh_date, weight: w.weight, trend: Math.round(trend * 10) / 10 });
  }
  return out;
}

/** Weekly rate of change (lb/week) from a least-squares fit of trend weight over the last `days` days. */
export function weeklyRate(points: TrendPoint[], endDate: string, days = 14): number | null {
  const start = addDays(endDate, -days + 1);
  const win = points.filter((p) => p.date >= start && p.date <= endDate);
  if (win.length < 5 || daysBetween(win[0].date, win[win.length - 1].date) < 6) return null;
  const xs = win.map((p) => daysBetween(start, p.date));
  const ys = win.map((p) => p.trend);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  return Math.round((num / den) * 7 * 100) / 100;
}

export interface Suggestion {
  rate: number;
  target: number;
  deltaCalories: number;
  message: string;
}

/**
 * Suggest a calorie change when the weekly rate has been off target for two consecutive weeks.
 * Tolerance is 0.25 lb/week; suggestions are ±100 to ±200 kcal in 50 kcal steps.
 */
export function adjustmentSuggestion(
  points: TrendPoint[],
  today: string,
  profile: Pick<Profile, "target_rate" | "phase" | "last_adjustment_at">,
): Suggestion | null {
  if (profile.last_adjustment_at && daysBetween(profile.last_adjustment_at.slice(0, 10), today) < 14) return null;
  const thisWeek = weeklyRate(points, today, 7 + 7);
  const lastWeek = weeklyRate(points, addDays(today, -7), 7 + 7);
  if (thisWeek === null || lastWeek === null) return null;
  const tol = 0.25;
  const target = profile.target_rate;
  const off1 = thisWeek - target;
  const off2 = lastWeek - target;
  if (Math.abs(off1) <= tol || Math.abs(off2) <= tol || Math.sign(off1) !== Math.sign(off2)) return null;
  const raw = (-off1 * 3500) / 7;
  const mag = Math.min(200, Math.max(100, Math.round(Math.abs(raw) / 50) * 50));
  const delta = Math.sign(raw) * mag;
  const dir = off1 > 0 ? "faster than" : "slower than";
  const verb = target > 0 ? "gaining" : target < 0 ? "losing" : "changing";
  const message =
    target === 0
      ? `Your trend weight is moving ${Math.abs(thisWeek).toFixed(2)} lb/week while you're trying to maintain.`
      : `You're ${verb} ${Math.abs(thisWeek).toFixed(2)} lb/week — ${dir} your ${Math.abs(target)} lb/week ${profile.phase} goal for 2 weeks.`;
  return { rate: thisWeek, target, deltaCalories: delta, message };
}

/* ---------- Fuel → Performance insights (Use case 5) ---------- */

export type Nutrient = "calories" | "carbs" | "protein";

export interface SessionPoint {
  workoutId: string;
  date: string;
  e1rm: number;
  /** e1RM relative to the average of nearby sessions (removes long-term strength progress), in %. */
  perf: number;
  intake: number;
}

/**
 * For each session containing `exercise`, take the best e1RM and the nutrient eaten in the `hours` before the session started.
 * Performance is detrended against the mean of up to 3 sessions on each side, so normal strength gains over months
 * don't masquerade as a nutrition effect.
 */
export function sessionPoints(
  exercise: string,
  nutrient: Nutrient,
  hours: number,
  workouts: Workout[],
  sets: LiftSet[],
  logs: FoodLog[],
): SessionPoint[] {
  const byWorkout = new Map<string, number>();
  for (const s of sets) {
    if (s.exercise !== exercise) continue;
    byWorkout.set(s.workout_id, Math.max(byWorkout.get(s.workout_id) ?? 0, s.e1rm));
  }
  const sessions = workouts
    .filter((w) => byWorkout.has(w.id))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
  const logTimes = logs.map((l) => ({ t: new Date(l.logged_at).getTime(), v: l[nutrient] * l.servings }));
  const raw = sessions.map((w) => {
    const start = new Date(w.start_time).getTime();
    const from = start - hours * 3600000;
    const intake = logTimes.filter((l) => l.t >= from && l.t < start).reduce((a, l) => a + l.v, 0);
    return { workoutId: w.id, date: w.workout_date, e1rm: byWorkout.get(w.id)!, intake: Math.round(intake) };
  });
  return raw.map((p, i) => {
    const neighbors = raw.slice(Math.max(0, i - 3), i + 4).filter((_, j) => j !== Math.min(i, 3));
    const base = neighbors.length ? neighbors.reduce((a, n) => a + n.e1rm, 0) / neighbors.length : p.e1rm;
    return { ...p, perf: Math.round(((p.e1rm - base) / base) * 1000) / 10 };
  });
}

export interface Insight {
  sessions: number;
  threshold: number;
  highAvg: number;
  lowAvg: number;
  diff: number;
  highCount: number;
  lowCount: number;
}

export const MIN_SESSIONS = 6;

/** Split sessions at the median intake and compare average detrended performance. */
export function insight(points: SessionPoint[]): Insight | null {
  if (points.length < MIN_SESSIONS) return null;
  const sorted = [...points].map((p) => p.intake).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const threshold = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const high = points.filter((p) => p.intake >= threshold);
  const low = points.filter((p) => p.intake < threshold);
  if (!high.length || !low.length) return null;
  const avg = (a: SessionPoint[]) => a.reduce((s, p) => s + p.perf, 0) / a.length;
  const highAvg = Math.round(avg(high) * 10) / 10;
  const lowAvg = Math.round(avg(low) * 10) / 10;
  return {
    sessions: points.length,
    threshold: Math.round(threshold),
    highAvg,
    lowAvg,
    diff: Math.round((highAvg - lowAvg) * 10) / 10,
    highCount: high.length,
    lowCount: low.length,
  };
}

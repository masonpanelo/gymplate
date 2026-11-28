"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { Info, Zap } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Card, Empty, PageHeader, Segmented, SelectField, Spinner, cx } from "@/components/ui";
import { MIN_SESSIONS, insight, sessionPoints, type Nutrient } from "@/lib/calc";
import { shortDate } from "@/lib/dates";
import type { FoodLog, LiftSet, Workout } from "@/lib/types";

const UNIT: Record<Nutrient, string> = { calories: "kcal", carbs: "g carbs", protein: "g protein" };

export default function InsightsPage() {
  const { db } = useApp();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [sets, setSets] = useState<LiftSet[]>([]);
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [exercise, setExercise] = useState("");
  const [nutrient, setNutrient] = useState<Nutrient>("carbs");
  const [hours, setHours] = useState<"24" | "48">("24");

  const load = useCallback(async () => {
    const [w, s, l] = await Promise.all([db.list<Workout>("workouts"), db.list<LiftSet>("lift_sets"), db.list<FoodLog>("food_logs")]);
    setWorkouts(w);
    setSets(s);
    setLogs(l);
    setLoading(false);
  }, [db]);
  useEffect(() => {
    load();
  }, [load]);

  // Lifts ranked by how many sessions they appear in
  const lifts = useMemo(() => {
    const c = new Map<string, Set<string>>();
    for (const s of sets) {
      if (!c.has(s.exercise)) c.set(s.exercise, new Set());
      c.get(s.exercise)!.add(s.workout_id);
    }
    return [...c.entries()].map(([name, ws]) => ({ name, n: ws.size })).sort((a, b) => b.n - a.n);
  }, [sets]);
  const ex = exercise || lifts[0]?.name || "";

  const points = useMemo(() => (ex ? sessionPoints(ex, nutrient, Number(hours), workouts, sets, logs) : []), [ex, nutrient, hours, workouts, sets, logs]);
  const result = insight(points);
  const data = points.map((p) => ({ ...p, label: shortDate(p.date) }));

  return (
    <>
      <PageHeader title="Insights" subtitle="Fuel → Performance: how what you eat shows up under the bar" />
      <div className="flex flex-col gap-4 px-4">
        {loading ? (
          <Spinner />
        ) : !lifts.length ? (
          <Empty
            icon={<Zap className="size-10" />}
            title="Log some lifts first"
            body={`Insights compare each top set with what you ate beforehand. Log at least ${MIN_SESSIONS} sessions of the same lift along with your food.`}
            action={
              <Link href="/train" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-semibold text-on-primary">
                Go to Train
              </Link>
            }
          />
        ) : (
          <>
            <Card className="flex flex-col gap-3">
              <SelectField label="Lift" value={ex} onChange={(e) => setExercise(e.target.value)} options={lifts.map((l) => ({ value: l.name, label: `${l.name} (${l.n} sessions)` }))} />
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">Compare against</p>
                <Segmented
                  label="Nutrient"
                  value={nutrient}
                  onChange={setNutrient}
                  options={[
                    { value: "carbs", label: "Carbs" },
                    { value: "calories", label: "Calories" },
                    { value: "protein", label: "Protein" },
                  ]}
                />
              </div>
              <div>
                <p className="mb-1 text-sm font-medium text-muted-foreground">Eaten in the</p>
                <Segmented
                  label="Time window before the session"
                  value={hours}
                  onChange={setHours}
                  options={[
                    { value: "24", label: "24 h before" },
                    { value: "48", label: "48 h before" },
                  ]}
                />
              </div>
            </Card>

            {result ? (
              <Card className={cx("border-2", Math.abs(result.diff) >= 1 ? "border-primary/70" : "border-border")} aria-live="polite">
                <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Your pattern</p>
                <p className="mt-1 font-heading text-3xl font-bold leading-tight">
                  {Math.abs(result.diff) < 1 ? (
                    <>No clear difference yet</>
                  ) : (
                    <>
                      {ex} e1RM is <span className="text-primary">{Math.abs(result.diff)}% {result.diff > 0 ? "higher" : "lower"}</span> after higher-{nutrient === "calories" ? "calorie" : nutrient === "carbs" ? "carb" : "protein"} days
                    </>
                  )}
                </p>
                <p className="mt-2 text-sm text-muted-foreground">
                  Sessions with {result.threshold.toLocaleString()}+ {UNIT[nutrient]} in the {hours} h before ({result.highCount} sessions) averaged {fmt(result.highAvg)} vs. your nearby sessions; sessions with less ({result.lowCount}) averaged {fmt(result.lowAvg)}.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2" role="table" aria-label="Average performance by intake">
                  <Band label={`≥ ${result.threshold} ${UNIT[nutrient]}`} value={result.highAvg} />
                  <Band label={`< ${result.threshold} ${UNIT[nutrient]}`} value={result.lowAvg} />
                </div>
              </Card>
            ) : (
              <Card>
                <p className="font-heading text-2xl font-bold">
                  {points.length} of {MIN_SESSIONS} sessions logged
                </p>
                <p className="text-sm text-muted-foreground">Log {MIN_SESSIONS - points.length} more {ex} sessions (with your food) to unlock this insight.</p>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={points.length} aria-valuemin={0} aria-valuemax={MIN_SESSIONS} aria-label="Sessions toward insight">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(points.length / MIN_SESSIONS) * 100}%` }} />
                </div>
              </Card>
            )}

            {points.length >= 2 ? (
              <Card>
                <h2 className="text-2xl font-bold uppercase">Each session</h2>
                <p className="mb-2 text-sm text-muted-foreground">
                  Across: {UNIT[nutrient]} eaten in the {hours} h before. Up: e1RM vs. your nearby sessions (0% = normal day for you).
                </p>
                <div className="h-64" role="img" aria-label={`Scatter chart of ${points.length} ${ex} sessions comparing ${nutrient} eaten beforehand with performance`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <ScatterChart margin={{ top: 8, right: 8, bottom: 16, left: -12 }}>
                      <CartesianGrid stroke="var(--color-border)" strokeOpacity={0.5} />
                      <XAxis
                        type="number"
                        dataKey="intake"
                        name={UNIT[nutrient]}
                        domain={["dataMin - 20", "dataMax + 20"]}
                        tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                        label={{ value: UNIT[nutrient], position: "insideBottom", offset: -8, fill: "var(--color-muted-foreground)", fontSize: 12 }}
                      />
                      <YAxis type="number" dataKey="perf" name="vs. nearby" unit="%" tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} width={52} />
                      <ZAxis range={[90, 90]} />
                      <ReferenceLine y={0} stroke="var(--color-muted-foreground)" strokeDasharray="4 4" />
                      {result ? <ReferenceLine x={result.threshold} stroke="var(--color-primary)" strokeOpacity={0.5} strokeDasharray="2 4" /> : null}
                      <Tooltip
                        cursor={{ strokeDasharray: "3 3" }}
                        contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12, color: "var(--color-foreground)" }}
                        content={({ payload }) => {
                          const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                          if (!p) return null;
                          return (
                            <div className="rounded-xl border border-border bg-surface px-3 py-2 text-sm">
                              <p className="font-semibold">{p.label}</p>
                              <p className="tabular">e1RM {Math.round(p.e1rm)} lb ({fmt(p.perf)})</p>
                              <p className="tabular text-muted-foreground">
                                {p.intake.toLocaleString()} {UNIT[nutrient]}
                              </p>
                            </div>
                          );
                        }}
                      />
                      <Scatter data={data} fill="var(--color-primary)" stroke="var(--color-card)" strokeWidth={2} isAnimationActive={false} />
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
                <details className="mt-2 text-sm">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold">Show as table</summary>
                  <table className="tabular w-full text-left">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="py-1 font-medium">Date</th>
                        <th className="py-1 font-medium">e1RM</th>
                        <th className="py-1 font-medium">vs. nearby</th>
                        <th className="py-1 font-medium">{UNIT[nutrient]}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...data].reverse().map((p) => (
                        <tr key={p.workoutId} className="border-t border-border">
                          <td className="py-1">{p.label}</td>
                          <td>{Math.round(p.e1rm)}</td>
                          <td>{fmt(p.perf)}</td>
                          <td>{p.intake.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </Card>
            ) : null}

            <p className="flex gap-2 px-1 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              Each session is compared with your sessions just before and after it, so normal strength gains over time don&apos;t skew the result. This shows a pattern in your own data, not proof of cause: sleep, stress and program changes matter too.
            </p>
          </>
        )}
      </div>
    </>
  );
}

function fmt(n: number) {
  return `${n > 0 ? "+" : ""}${n}%`;
}

function Band({ label, value }: { label: string; value: number }) {
  return (
    <div role="row" className="rounded-xl bg-background p-3 text-center">
      <p role="cell" className="tabular font-heading text-3xl font-bold">
        {fmt(value)}
      </p>
      <p role="cell" className="text-xs text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

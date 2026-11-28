"use client";

import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, Dumbbell, Minus, Plus, Settings, Scale } from "lucide-react";
import { useProfile } from "@/components/AppProvider";
import { SupplementChecklist } from "@/components/SupplementChecklist";
import { Card, MacroBar, PageHeader, Ring, Spinner } from "@/components/ui";
import { totals, weeklyRate } from "@/lib/calc";
import { timeStr, today } from "@/lib/dates";
import { useDay } from "@/lib/useDay";
import { useWeighIns } from "@/lib/useSeries";

const PHASE_LABEL = { bulk: "Bulking", cut: "Cutting", maintain: "Maintaining" } as const;

export default function Home() {
  const profile = useProfile();
  const date = today();
  const { logs, workouts, supplements, taken, loading, reload } = useDay(date);
  const { trend } = useWeighIns();

  const food = totals(logs);
  const exercise = workouts.reduce((a, w) => a + w.calories_burned, 0);
  const budget = profile.calorie_target + exercise;
  const remaining = Math.round(budget - food.calories);
  const latest = trend.at(-1);
  const rate = weeklyRate(trend, date);
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <>
      <PageHeader
        title="Today"
        subtitle={`${greet}${profile.name ? `, ${profile.name}` : ""}`}
        right={
          <Link href="/settings" aria-label="Settings and goals" className="inline-flex size-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground">
            <Settings className="size-6" aria-hidden />
          </Link>
        }
      />
      <div className="flex flex-col gap-4 px-4">
        <Card className="flex flex-col items-center gap-4">
          {loading ? (
            <Spinner />
          ) : (
            <>
              <Ring value={food.calories} max={budget} label={`${Math.abs(remaining)} calories ${remaining >= 0 ? "remaining" : "over"}`}>
                <span className={`tabular font-heading text-5xl font-bold ${remaining < 0 ? "text-destructive" : ""}`}>{Math.abs(remaining).toLocaleString()}</span>
                <span className="text-sm text-muted-foreground">{remaining >= 0 ? "kcal remaining" : "kcal over"}</span>
              </Ring>
              <p className="tabular text-sm text-muted-foreground">
                {profile.calorie_target.toLocaleString()} goal − {Math.round(food.calories).toLocaleString()} food + {exercise} exercise
              </p>
              <div className="grid w-full gap-3">
                <MacroBar label="Protein" value={food.protein} target={profile.protein_g} color="var(--color-protein)" />
                <MacroBar label="Carbs" value={food.carbs} target={profile.carbs_g} color="var(--color-carbs)" />
                <MacroBar label="Fat" value={food.fat} target={profile.fat_g} color="var(--color-fat)" />
              </div>
              <Link href="/diary" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-on-primary hover:brightness-110">
                <Plus className="size-5" aria-hidden /> Log food
              </Link>
            </>
          )}
        </Card>

        <div className="grid grid-cols-2 gap-4">
          <Link href="/progress" className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/60">
            <p className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              <Scale className="size-4" aria-hidden /> Trend weight
            </p>
            <p className="tabular font-heading text-3xl font-bold">{latest ? `${latest.trend}` : "—"}<span className="text-base font-normal text-muted-foreground"> lb</span></p>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              {rate === null ? (
                "Log a week of weigh-ins"
              ) : (
                <>
                  {rate > 0.05 ? <ArrowUpRight className="size-4" aria-hidden /> : rate < -0.05 ? <ArrowDownRight className="size-4" aria-hidden /> : <Minus className="size-4" aria-hidden />}
                  <span className="tabular">
                    {rate > 0 ? "+" : ""}
                    {rate.toFixed(2)} lb/wk
                  </span>
                </>
              )}
            </p>
          </Link>
          <Link href="/settings" className="rounded-2xl border border-border bg-card p-4 transition-colors hover:border-primary/60">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Phase</p>
            <p className="font-heading text-3xl font-bold text-primary">{PHASE_LABEL[profile.phase]}</p>
            <p className="tabular text-sm text-muted-foreground">
              Goal {profile.target_rate > 0 ? "+" : ""}
              {profile.target_rate} lb/wk
            </p>
          </Link>
        </div>

        <Card>
          <h2 className="mb-2 flex items-center gap-2 text-2xl font-bold uppercase">
            <Dumbbell className="size-5 text-primary" aria-hidden /> Training
          </h2>
          {workouts.length ? (
            <ul className="flex flex-col gap-1">
              {workouts.map((w) => (
                <li key={w.id} className="flex justify-between">
                  <span className="font-semibold">{w.split} day</span>
                  <span className="tabular text-muted-foreground">
                    {timeStr(w.start_time)}–{timeStr(w.end_time)} · {w.calories_burned} kcal
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No workout logged today. Rest day, or log your session to tag pre/post-workout meals.</p>
          )}
          <Link href="/train" className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-muted font-semibold hover:bg-border">
            {workouts.length ? "View workouts" : "Log a workout"}
          </Link>
        </Card>

        <SupplementChecklist date={date} supplements={supplements} taken={taken} onChange={reload} />
      </div>
    </>
  );
}

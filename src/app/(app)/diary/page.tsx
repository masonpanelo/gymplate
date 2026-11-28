"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useApp, useProfile } from "@/components/AppProvider";
import { DateNav } from "@/components/DateNav";
import { FoodPicker, ServingForm } from "@/components/FoodPicker";
import { SupplementChecklist } from "@/components/SupplementChecklist";
import { Button, Card, Dot, ErrorText, PageHeader, Sheet, Spinner, cx } from "@/components/ui";
import { timingTag, totals } from "@/lib/calc";
import { timeStr, today } from "@/lib/dates";
import { MEALS, type FoodLog, type Meal } from "@/lib/types";
import { useDay } from "@/lib/useDay";

export default function DiaryPage() {
  const profile = useProfile();
  const { db } = useApp();
  const [date, setDate] = useState(today());
  const { logs, workouts, supplements, taken, loading, error, reload } = useDay(date);
  const [adding, setAdding] = useState<Meal | null>(null);
  const [editing, setEditing] = useState<FoodLog | null>(null);

  const food = totals(logs);
  const exercise = workouts.reduce((a, w) => a + w.calories_burned, 0);
  const remaining = Math.round(profile.calorie_target - food.calories + exercise);

  return (
    <>
      <PageHeader title="Diary" />
      <div className="flex flex-col gap-4 px-4">
        <DateNav date={date} onChange={setDate} />

        {/* MyFitnessPal-style "calories remaining" equation */}
        <Card flush className="p-3">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">Calories remaining</h2>
          <div className="tabular grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-center gap-1 text-center">
            <Eq value={profile.calorie_target} label="Goal" />
            <Op>−</Op>
            <Eq value={Math.round(food.calories)} label="Food" />
            <Op>+</Op>
            <Eq value={exercise} label="Exercise" />
            <Op>=</Op>
            <Eq value={remaining} label="Remaining" className={remaining < 0 ? "text-destructive" : "text-accent"} />
          </div>
          <p className="tabular mt-2 text-center text-sm">
            <span><Dot color="protein" />P {Math.round(food.protein)}/{profile.protein_g} g</span> ·{" "}
            <span><Dot color="carbs" />C {Math.round(food.carbs)}/{profile.carbs_g} g</span> ·{" "}
            <span><Dot color="fat" />F {Math.round(food.fat)}/{profile.fat_g} g</span>
          </p>
        </Card>

        <ErrorText>{error}</ErrorText>
        {loading ? <Spinner /> : null}

        {!loading &&
          MEALS.map((meal) => {
            const items = logs.filter((l) => l.meal === meal);
            const t = totals(items);
            return (
              <Card key={meal} flush>
                <div className="flex items-center justify-between px-4 pt-3 pb-1">
                  <h2 className="text-2xl font-bold uppercase">{meal}</h2>
                  <span className="tabular font-semibold">{Math.round(t.calories)} kcal</span>
                </div>
                {items.length ? (
                  <ul className="divide-y divide-border">
                    {items.map((l) => {
                      const tag = timingTag(l.logged_at, workouts);
                      return (
                        <li key={l.id}>
                          <button type="button" onClick={() => setEditing(l)} className="flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-muted/50">
                            <div className="min-w-0 flex-1">
                              <p className="flex items-center gap-2 truncate font-semibold">
                                <span className="truncate">{l.name}</span>
                                {tag ? (
                                  <span className={cx("shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase", tag === "pre" ? "bg-secondary/20 text-secondary" : "bg-accent/15 text-accent")}>
                                    {tag === "pre" ? "Pre-workout" : "Post-workout"}
                                  </span>
                                ) : null}
                              </p>
                              <p className="truncate text-sm text-muted-foreground">
                                {l.brand ? `${l.brand}, ` : ""}
                                {l.servings !== 1 ? `${l.servings} × ` : ""}
                                {l.serving_label} · {timeStr(l.logged_at)}
                              </p>
                            </div>
                            <span className="tabular font-semibold">{Math.round(l.calories * l.servings)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                <div className="px-2 pb-2">
                  <Button variant="ghost" className="w-full justify-start text-primary" onClick={() => setAdding(meal)}>
                    <Plus className="size-5" aria-hidden /> Add food
                  </Button>
                </div>
              </Card>
            );
          })}

        <SupplementChecklist date={date} supplements={supplements} taken={taken} onChange={reload} />
      </div>

      <FoodPicker open={adding !== null} date={date} meal={adding ?? "breakfast"} onClose={() => setAdding(null)} onAdded={reload} />

      <Sheet open={!!editing} title="Edit entry" onClose={() => setEditing(null)}>
        {editing ? (
          <ServingForm
            food={editing}
            date={editing.log_date}
            initialMeal={editing.meal}
            existing={editing}
            onSaved={() => {
              setEditing(null);
              reload();
            }}
            onDelete={async () => {
              await db.remove("food_logs", editing.id);
              setEditing(null);
              reload();
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

function Eq({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div>
      <p className={cx("font-heading text-xl font-bold", className)}>{value.toLocaleString()}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  );
}
function Op({ children }: { children: string }) {
  return (
    <span className="text-muted-foreground" aria-hidden>
      {children}
    </span>
  );
}

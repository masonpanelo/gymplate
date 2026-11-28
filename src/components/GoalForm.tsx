"use client";

import { useMemo, useState } from "react";
import { ACTIVITY_LABELS, DEFAULT_RATE, computeTargets, maintenanceCalories } from "@/lib/calc";
import type { Activity, PhaseType, Sex } from "@/lib/types";
import { Button, Dot, ErrorText, Field, Segmented, SelectField } from "./ui";

export interface GoalValues {
  name: string;
  sex: Sex;
  age: number;
  heightIn: number;
  weightLb: number;
  activity: Activity;
  trainingDays: number;
  phase: PhaseType;
  targetRate: number;
}

const RATE_OPTIONS: Record<PhaseType, { value: string; label: string }[]> = {
  bulk: [
    { value: "0.25", label: "Lean bulk: +0.25 lb/week" },
    { value: "0.5", label: "Standard: +0.5 lb/week" },
    { value: "0.75", label: "Aggressive: +0.75 lb/week" },
  ],
  cut: [
    { value: "-0.5", label: "Slow: −0.5 lb/week" },
    { value: "-1", label: "Standard: −1 lb/week" },
    { value: "-1.5", label: "Aggressive: −1.5 lb/week" },
  ],
  maintain: [{ value: "0", label: "Hold weight steady" }],
};

/** Shared by onboarding and settings. Shows the calculated targets live before saving. */
export function GoalForm({ initial, submitLabel, onSubmit }: { initial: GoalValues; submitLabel: string; onSubmit: (v: GoalValues) => Promise<void> }) {
  const [v, setV] = useState(initial);
  const [ft, setFt] = useState(String(Math.floor(initial.heightIn / 12)));
  const [inch, setInch] = useState(String(Math.round(initial.heightIn % 12)));
  const [weight, setWeight] = useState(initial.weightLb ? String(initial.weightLb) : "");
  const [age, setAge] = useState(initial.age ? String(initial.age) : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const heightIn = Number(ft) * 12 + Number(inch || 0);
  const valid = Number(age) >= 13 && Number(age) <= 100 && heightIn >= 48 && heightIn <= 96 && Number(weight) >= 70 && Number(weight) <= 600;

  const preview = useMemo(() => {
    if (!valid) return null;
    const input = { sex: v.sex, weightLb: Number(weight), heightIn, age: Number(age), activity: v.activity, phase: v.phase, targetRate: v.targetRate };
    return { ...computeTargets(input), tdee: Math.round(maintenanceCalories(v.sex, Number(weight), heightIn, Number(age), v.activity)) };
  }, [v, weight, heightIn, age, valid]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return setError("Check your age (13–100), height, and weight (70–600 lb).");
    setError(null);
    setBusy(true);
    try {
      await onSubmit({ ...v, age: Number(age), heightIn, weightLb: Number(weight) });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="First name" autoComplete="given-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
      <Segmented
        label="Sex (for calorie formula)"
        value={v.sex}
        onChange={(sex) => setV({ ...v, sex })}
        options={[
          { value: "male", label: "Male" },
          { value: "female", label: "Female" },
        ]}
      />
      <div className="grid grid-cols-3 gap-3">
        <Field label="Age" inputMode="numeric" type="number" value={age} onChange={(e) => setAge(e.target.value)} />
        <Field label="Height (ft)" inputMode="numeric" type="number" suffix="ft" value={ft} onChange={(e) => setFt(e.target.value)} />
        <Field label="Height (in)" inputMode="numeric" type="number" suffix="in" value={inch} onChange={(e) => setInch(e.target.value)} />
      </div>
      <Field label="Current bodyweight" inputMode="decimal" type="number" step="0.1" suffix="lb" value={weight} onChange={(e) => setWeight(e.target.value)} />
      <SelectField
        label="Activity outside the gym"
        value={v.activity}
        onChange={(e) => setV({ ...v, activity: e.target.value as Activity })}
        options={Object.entries(ACTIVITY_LABELS).map(([value, label]) => ({ value, label }))}
      />
      <Field
        label="Training days per week"
        type="number"
        inputMode="numeric"
        min={0}
        max={7}
        value={v.trainingDays}
        onChange={(e) => setV({ ...v, trainingDays: Number(e.target.value) })}
      />
      <div>
        <p className="mb-1 text-sm font-medium text-muted-foreground">Current phase</p>
        <Segmented
          label="Current phase"
          value={v.phase}
          onChange={(phase) => setV({ ...v, phase, targetRate: DEFAULT_RATE[phase] })}
          options={[
            { value: "bulk", label: "Bulk" },
            { value: "cut", label: "Cut" },
            { value: "maintain", label: "Maintain" },
          ]}
        />
      </div>
      <SelectField label="Target rate" value={String(v.targetRate)} onChange={(e) => setV({ ...v, targetRate: Number(e.target.value) })} options={RATE_OPTIONS[v.phase]} />

      {preview ? (
        <div className="rounded-2xl border border-primary/50 bg-primary/10 p-4" aria-live="polite">
          <p className="text-sm text-muted-foreground">Estimated maintenance: {preview.tdee.toLocaleString()} kcal/day</p>
          <p className="font-heading text-3xl font-bold">
            <span className="tabular">{preview.calorie_target.toLocaleString()}</span> kcal/day
          </p>
          <p className="tabular text-sm">
            <span><Dot color="protein" />Protein {preview.protein_g} g</span> · <span><Dot color="carbs" />Carbs {preview.carbs_g} g</span> ·{" "}
            <span><Dot color="fat" />Fat {preview.fat_g} g</span>
          </p>
        </div>
      ) : null}
      <ErrorText>{error}</ErrorText>
      <Button type="submit" loading={busy} className="text-lg">
        {submitLabel}
      </Button>
    </form>
  );
}

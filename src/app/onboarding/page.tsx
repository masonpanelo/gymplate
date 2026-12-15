"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { GoalForm, type GoalValues } from "@/components/GoalForm";
import { Spinner } from "@/components/ui";
import { Footer } from "@/components/Footer";
import { computeTargets } from "@/lib/calc";
import { today } from "@/lib/dates";
import { DEFAULT_SUPPLEMENTS } from "@/lib/defaults";
import type { Profile } from "@/lib/types";

export default function Onboarding() {
  const { db, user, profile, ready, refresh } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/login");
    else if (profile) router.replace("/");
  }, [ready, user, profile, router]);

  if (!ready || !user) return <Spinner />;

  async function save(v: GoalValues) {
    const t = computeTargets({ ...v });
    const p: Profile = {
      id: user!.id,
      name: v.name.trim(),
      sex: v.sex,
      age: v.age,
      height_in: v.heightIn,
      activity: v.activity,
      training_days: v.trainingDays,
      phase: v.phase,
      target_rate: v.targetRate,
      ...t,
      last_adjustment_at: null,
    };
    await db.upsert("profiles", p);
    await db.insert("phases", { type: v.phase, start_date: today(), end_date: null, target_rate: v.targetRate });
    await db.upsert("weigh_ins", { weigh_date: today(), weight: v.weightLb });
    await db.insertMany("supplements", DEFAULT_SUPPLEMENTS);
    await refresh();
    router.replace("/");
  }

  return (
    <main className="mx-auto max-w-md px-5 pt-[calc(env(safe-area-inset-top)+24px)] pb-12">
      <h1 className="text-4xl font-bold uppercase">Set your goals</h1>
      <p className="mb-6 mt-1 text-muted-foreground">GymPlate uses these to set your calorie and macro targets. You can change them anytime.</p>
      <GoalForm
        submitLabel="Start tracking"
        initial={{ name: "", sex: "male", age: 0, heightIn: 70, weightLb: 0, activity: "moderate", trainingDays: 4, phase: "bulk", targetRate: 0.5 }}
        onSubmit={save}
      />
      <Footer />
    </main>
  );
}

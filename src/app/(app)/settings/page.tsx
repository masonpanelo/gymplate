"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Database, LogOut, Plus, Trash2 } from "lucide-react";
import { useApp, useProfile } from "@/components/AppProvider";
import { GoalForm, type GoalValues } from "@/components/GoalForm";
import { Button, Card, ErrorText, Field, IconButton, Sheet, Spinner } from "@/components/ui";
import { computeTargets } from "@/lib/calc";
import { addDays, today } from "@/lib/dates";
import { loadSampleData } from "@/lib/seed";
import type { Phase, Profile, Supplement, WeighIn } from "@/lib/types";

export default function SettingsPage() {
  const { db, user, refresh } = useApp();
  const profile = useProfile();
  const router = useRouter();
  const [weight, setWeight] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [supps, setSupps] = useState<Supplement[]>([]);
  const [newSupp, setNewSupp] = useState({ name: "", dose: "" });
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedErr, setSeedErr] = useState<string | null>(null);

  const loadSupps = useCallback(async () => setSupps(await db.list<Supplement>("supplements", { order: ["sort", "asc"] })), [db]);
  useEffect(() => {
    db.list<WeighIn>("weigh_ins", { order: ["weigh_date", "desc"], limit: 1 }).then((w) => setWeight(w[0]?.weight ?? 180));
    loadSupps();
  }, [db, loadSupps]);

  async function saveGoals(v: GoalValues) {
    const patch: Partial<Profile> = {
      name: v.name.trim(),
      sex: v.sex,
      age: v.age,
      height_in: v.heightIn,
      activity: v.activity,
      training_days: v.trainingDays,
      phase: v.phase,
      target_rate: v.targetRate,
      ...computeTargets(v),
      last_adjustment_at: null,
    };
    if (v.phase !== profile.phase || v.targetRate !== profile.target_rate) {
      // Close the current phase and start a new one, so photos and history stay grouped by phase
      const current = await db.list<Phase>("phases", { eq: { end_date: null } });
      for (const p of current) await db.update<Phase>("phases", p.id, { end_date: p.start_date >= today() ? today() : addDays(today(), -1) });
      await db.insert<Phase>("phases", { type: v.phase, start_date: today(), end_date: null, target_rate: v.targetRate });
    }
    if (v.weightLb !== weight) {
      const existing = await db.list<WeighIn>("weigh_ins", { eq: { weigh_date: today() } });
      if (existing[0]) await db.update<WeighIn>("weigh_ins", existing[0].id, { weight: v.weightLb });
      else await db.insert<WeighIn>("weigh_ins", { weigh_date: today(), weight: v.weightLb });
    }
    await db.update<Profile>("profiles", profile.id, patch);
    await refresh();
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }

  async function addSupp(e: React.FormEvent) {
    e.preventDefault();
    if (!newSupp.name.trim()) return;
    await db.insert<Supplement>("supplements", { name: newSupp.name.trim(), dose: newSupp.dose.trim(), sort: supps.length });
    setNewSupp({ name: "", dose: "" });
    loadSupps();
  }

  async function seed() {
    setSeeding(true);
    setSeedErr(null);
    try {
      await loadSampleData(db, profile);
      setConfirmSeed(false);
      router.push("/insights");
    } catch (e) {
      setSeedErr((e as Error).message);
    } finally {
      setSeeding(false);
    }
  }

  return (
    <>
      <header className="flex items-center gap-2 px-2 pt-[calc(env(safe-area-inset-top)+12px)] pb-2">
        <Link href="/" aria-label="Back to Today" className="inline-flex size-11 items-center justify-center rounded-xl hover:bg-muted">
          <ArrowLeft className="size-6" aria-hidden />
        </Link>
        <h1 className="text-4xl font-bold uppercase">Settings</h1>
      </header>
      <div className="flex flex-col gap-4 px-4">
        <Card>
          <h2 className="mb-3 text-2xl font-bold uppercase">Goals & targets</h2>
          {weight === null ? (
            <Spinner />
          ) : (
            <GoalForm
              submitLabel="Save goals"
              initial={{
                name: profile.name,
                sex: profile.sex,
                age: profile.age,
                heightIn: profile.height_in,
                weightLb: weight,
                activity: profile.activity,
                trainingDays: profile.training_days,
                phase: profile.phase,
                targetRate: profile.target_rate,
              }}
              onSubmit={saveGoals}
            />
          )}
          {saved ? (
            <p role="status" className="mt-2 text-sm font-semibold text-accent">
              Saved. Your targets are updated.
            </p>
          ) : null}
        </Card>

        <Card>
          <h2 className="mb-2 text-2xl font-bold uppercase">Supplements</h2>
          <ul className="divide-y divide-border">
            {supps.map((s) => (
              <li key={s.id} className="flex items-center justify-between py-1">
                <span>
                  <span className="font-semibold">{s.name}</span> <span className="text-sm text-muted-foreground">{s.dose}</span>
                </span>
                <IconButton
                  label={`Remove ${s.name}`}
                  onClick={async () => {
                    await db.remove("supplements", s.id);
                    loadSupps();
                  }}
                >
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
          <form onSubmit={addSupp} className="mt-2 grid grid-cols-[1fr_6rem_auto] items-end gap-2">
            <Field label="Name" value={newSupp.name} onChange={(e) => setNewSupp({ ...newSupp, name: e.target.value })} placeholder="e.g. Fish oil" />
            <Field label="Dose" value={newSupp.dose} onChange={(e) => setNewSupp({ ...newSupp, dose: e.target.value })} placeholder="2 g" />
            <IconButton label="Add supplement" type="submit" className="bg-muted text-foreground">
              <Plus className="size-5" aria-hidden />
            </IconButton>
          </form>
        </Card>

        <Card>
          <h2 className="mb-1 flex items-center gap-2 text-2xl font-bold uppercase">
            <Database className="size-5 text-primary" aria-hidden /> Sample data
          </h2>
          <p className="text-sm text-muted-foreground">Fill the app with 8 weeks of realistic food, workouts, weigh-ins and supplements to try every feature, including Insights.</p>
          <Button variant="secondary" className="mt-3 w-full" onClick={() => setConfirmSeed(true)}>
            Load sample data
          </Button>
        </Card>

        <Card>
          <h2 className="mb-1 text-2xl font-bold uppercase">Account</h2>
          <p className="text-sm text-muted-foreground">{user?.email}</p>
          <Button
            variant="danger"
            className="mt-3 w-full"
            onClick={async () => {
              await db.signOut();
              await refresh();
              router.replace("/login");
            }}
          >
            <LogOut className="size-5" aria-hidden /> Log out
          </Button>
        </Card>
      </div>

      <Sheet open={confirmSeed} title="Replace your data?" onClose={() => setConfirmSeed(false)}>
        <p>This replaces your diary, workouts, weigh-ins and supplement check-offs with 8 weeks of sample data. Your goals, custom foods and photos stay.</p>
        <div className="mt-3">
          <ErrorText>{seedErr}</ErrorText>
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => setConfirmSeed(false)}>
            Cancel
          </Button>
          <Button className="flex-[2]" loading={seeding} onClick={seed}>
            Replace with sample data
          </Button>
        </div>
      </Sheet>
    </>
  );
}

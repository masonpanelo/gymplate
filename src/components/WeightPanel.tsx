"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Scatter, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Check, Scale, Trash2 } from "lucide-react";
import { useApp, useProfile } from "./AppProvider";
import { Button, Card, Empty, ErrorText, Field, IconButton, Segmented, Spinner, cx } from "./ui";
import { adjustmentSuggestion, macrosFor, weeklyRate } from "@/lib/calc";
import { addDays, prettyDate, shortDate, today } from "@/lib/dates";
import type { Profile, WeighIn } from "@/lib/types";
import { useWeighIns } from "@/lib/useSeries";

type Range = "30" | "90" | "all";

export function WeightPanel() {
  const { db, refresh } = useApp();
  const profile = useProfile();
  const { weighIns, trend, loading, reload } = useWeighIns();
  const [range, setRange] = useState<Range>("30");
  const [date, setDate] = useState(today());
  const [weight, setWeight] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const t = today();
  const latest = trend.at(-1);
  const rate = weeklyRate(trend, t);
  const suggestion = adjustmentSuggestion(trend, t, profile);
  const onTarget = rate !== null && Math.abs(rate - profile.target_rate) <= 0.25;

  const data = useMemo(() => {
    const from = range === "all" ? "0000" : addDays(t, -Number(range) + 1);
    return trend.filter((p) => p.date >= from).map((p) => ({ ...p, label: shortDate(p.date) }));
  }, [trend, range, t]);

  const domain = useMemo(() => {
    if (!data.length) return [0, 1];
    const vals = data.flatMap((d) => [d.weight, d.trend]);
    return [Math.floor(Math.min(...vals) - 1), Math.ceil(Math.max(...vals) + 1)];
  }, [data]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const w = Number(weight);
    if (!(w >= 70 && w <= 600)) return setError("Enter a weight between 70 and 600 lb.");
    setBusy(true);
    setError(null);
    try {
      const existing = weighIns.find((x) => x.weigh_date === date);
      if (existing) await db.update<WeighIn>("weigh_ins", existing.id, { weight: w });
      else await db.insert<WeighIn>("weigh_ins", { weigh_date: date, weight: w });
      setWeight("");
      await reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function applySuggestion(accept: boolean) {
    if (!suggestion) return;
    const patch: Partial<Profile> = { last_adjustment_at: new Date().toISOString() };
    if (accept) Object.assign(patch, macrosFor(profile.calorie_target + suggestion.deltaCalories, latest?.trend ?? 180, profile.phase));
    await db.update<Profile>("profiles", profile.id, patch);
    await refresh();
  }

  if (loading) return <Spinner />;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Trend weight</p>
            <p className="tabular font-heading text-4xl font-bold">
              {latest ? latest.trend : "—"}
              <span className="text-base font-normal text-muted-foreground"> lb</span>
            </p>
            {latest ? <p className="tabular text-sm text-muted-foreground">Last scale reading {latest.weight} lb</p> : null}
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Weekly rate</p>
            <p className="tabular font-heading text-4xl font-bold">{rate === null ? "—" : `${rate > 0 ? "+" : ""}${rate.toFixed(2)}`}</p>
            {rate === null ? (
              <p className="text-sm text-muted-foreground">Needs about a week of weigh-ins</p>
            ) : (
              <p className={cx("flex items-center gap-1 text-sm font-semibold", onTarget ? "text-accent" : "text-secondary")}>
                {onTarget ? <Check className="size-4" aria-hidden /> : <AlertTriangle className="size-4" aria-hidden />}
                {onTarget ? "On target" : "Off target"} (goal {profile.target_rate > 0 ? "+" : ""}
                {profile.target_rate})
              </p>
            )}
          </div>
        </div>
      </Card>

      {suggestion ? (
        <Card className="border-secondary/60 bg-secondary/10" role="status">
          <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
            <AlertTriangle className="size-5 text-secondary" aria-hidden /> Suggested adjustment
          </h2>
          <p className="mt-1">{suggestion.message}</p>
          <p className="mt-2 font-semibold">
            {suggestion.deltaCalories > 0 ? "Add" : "Cut"} {Math.abs(suggestion.deltaCalories)} kcal/day → {(profile.calorie_target + suggestion.deltaCalories).toLocaleString()} kcal target
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => applySuggestion(false)}>
              Dismiss
            </Button>
            <Button className="flex-[2]" onClick={() => applySuggestion(true)}>
              Apply new target
            </Button>
          </div>
        </Card>
      ) : null}

      <Card>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-2xl font-bold uppercase">Bodyweight</h2>
          <Segmented
            label="Chart range"
            value={range}
            onChange={setRange}
            className="w-44"
            options={[
              { value: "30", label: "30d" },
              { value: "90", label: "90d" },
              { value: "all", label: "All" },
            ]}
          />
        </div>
        {data.length >= 2 ? (
          <div className="h-60" role="img" aria-label={`Bodyweight chart: trend weight ${data[0].trend} lb on ${data[0].label} to ${data.at(-1)!.trend} lb on ${data.at(-1)!.label}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="var(--color-border)" strokeOpacity={0.5} vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} minTickGap={24} />
                <YAxis domain={domain} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
                <Tooltip
                  cursor={{ stroke: "var(--color-muted-foreground)", strokeDasharray: "3 3" }}
                  contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-border)", borderRadius: 12, color: "var(--color-foreground)" }}
                  labelStyle={{ color: "var(--color-muted-foreground)" }}
                  formatter={(v, n) => [`${v} lb`, n === "trend" ? "Trend" : "Scale"]}
                />
                <Legend formatter={(v) => <span className="text-sm text-foreground">{v === "trend" ? "Trend weight" : "Scale weight"}</span>} />
                <Scatter dataKey="weight" name="weight" fill="var(--color-muted-foreground)" fillOpacity={0.7} r={4} isAnimationActive={false} />
                <Line dataKey="trend" name="trend" type="monotone" stroke="var(--color-primary)" strokeWidth={2.5} dot={false} activeDot={{ r: 5 }} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <Empty icon={<Scale className="size-10" />} title="Not enough weigh-ins" body="Weigh in each morning after the bathroom, before eating. The trend line appears after two entries." />
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Dots are daily scale readings. The orange trend line smooths out water and sodium swings, so one salty dinner doesn&apos;t look like fat gain.
        </p>
      </Card>

      <Card>
        <h2 className="mb-2 text-2xl font-bold uppercase">Log weigh-in</h2>
        <form onSubmit={add} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2" noValidate>
          <Field label="Date" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          <Field label="Weight" type="number" inputMode="decimal" step="0.1" suffix="lb" value={weight} onChange={(e) => setWeight(e.target.value)} />
          <Button type="submit" loading={busy}>
            Save
          </Button>
        </form>
        <div className="mt-2">
          <ErrorText>{error}</ErrorText>
        </div>
        {weighIns.length ? (
          <>
            <h3 className="mt-4 text-sm font-semibold uppercase tracking-wide text-muted-foreground">History</h3>
            <ul className="divide-y divide-border">
              {[...trend]
                .reverse()
                .slice(0, showAll ? undefined : 7)
                .map((p) => {
                  const w = weighIns.find((x) => x.weigh_date === p.date)!;
                  return (
                    <li key={p.date} className="tabular flex items-center justify-between py-1">
                      <span>{prettyDate(p.date)}</span>
                      <span>
                        {p.weight} lb <span className="text-sm text-muted-foreground">· trend {p.trend}</span>
                      </span>
                      <IconButton
                        label={`Delete weigh-in for ${prettyDate(p.date)}`}
                        onClick={async () => {
                          await db.remove("weigh_ins", w.id);
                          reload();
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconButton>
                    </li>
                  );
                })}
            </ul>
            {weighIns.length > 7 ? (
              <Button variant="ghost" className="w-full" onClick={() => setShowAll(!showAll)}>
                {showAll ? "Show less" : `Show all ${weighIns.length}`}
              </Button>
            ) : null}
          </>
        ) : null}
      </Card>
    </div>
  );
}

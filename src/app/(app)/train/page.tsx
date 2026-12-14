"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Dumbbell, Plus, Trash2, Trophy } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  Button,
  Card,
  Empty,
  ErrorText,
  Field,
  IconButton,
  PageHeader,
  SelectField,
  Sheet,
  Spinner,
} from "@/components/ui";
import { e1rm, findPRs, liftingCalories } from "@/lib/calc";
import {
  combine,
  hhmm,
  nowHHMM,
  prettyDate,
  timeStr,
  today,
} from "@/lib/dates";
import {
  EXERCISE_GROUPS,
  KEY_LIFTS,
  SPLITS,
  SPLIT_GROUPS,
  type LiftSet,
  type WeighIn,
  type Workout,
} from "@/lib/types";

const CUSTOM = "__custom__";

/** Suggest the next exercise for a split that isn't already in the form. */
function suggest(split: string, chosen: string[]): string {
  // Alternate between the split's muscle groups (Upper: Bench, Row, Press, Curl, then the next of each)
  const skip = split === "Upper" ? ["Deadlift", "Rack Pull"] : [];
  const groups = (
    SPLIT_GROUPS[split] ?? ["Legs & Glutes", "Chest", "Back"]
  ).map((g) => EXERCISE_GROUPS[g].filter((ex) => !skip.includes(ex)));
  const longest = Math.max(...groups.map((g) => g.length));
  for (let i = 0; i < longest; i++)
    for (const g of groups) if (g[i] && !chosen.includes(g[i])) return g[i];
  return KEY_LIFTS.find((ex) => !chosen.includes(ex)) ?? KEY_LIFTS[0];
}

export default function TrainPage() {
  const { db } = useApp();
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [sets, setSets] = useState<LiftSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Workout | "new" | null>(null);
  const [limit, setLimit] = useState(10);

  const load = useCallback(async () => {
    const [w, s] = await Promise.all([
      db.list<Workout>("workouts", { order: ["start_time", "desc"] }),
      db.list<LiftSet>("lift_sets"),
    ]);
    setWorkouts(w);
    setSets(s);
    setLoading(false);
  }, [db]);
  useEffect(() => {
    load();
  }, [load]);

  const prs = useMemo(
    () => findPRs(sets, new Map(workouts.map((w) => [w.id, w]))),
    [sets, workouts],
  );

  // Best e1RM per key lift, for the summary strip
  const bests = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of sets)
      m.set(s.exercise, Math.max(m.get(s.exercise) ?? 0, s.e1rm));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  }, [sets]);

  return (
    <>
      <PageHeader
        title="Train"
        subtitle="Log sessions and the top set of each exercise"
        right={
          <Button onClick={() => setEditing("new")} aria-label="Log a workout">
            <Plus className="size-5" aria-hidden /> Log
          </Button>
        }
      />
      <div className="flex flex-col gap-4 px-4">
        {bests.length ? (
          <Card>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Best estimated 1RM
            </h2>
            <ul className="grid grid-cols-2 gap-3">
              {bests.map(([ex, v]) => (
                <li key={ex}>
                  <p className="tabular font-heading text-3xl font-bold">
                    {Math.round(v)}
                    <span className="text-base font-normal text-muted-foreground">
                      {" "}
                      lb
                    </span>
                  </p>
                  <p className="text-sm text-muted-foreground">{ex}</p>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}

        {loading ? (
          <Spinner />
        ) : workouts.length ? (
          workouts.slice(0, limit).map((w) => {
            const ws = sets.filter((s) => s.workout_id === w.id);
            return (
              <Card key={w.id} flush>
                <button
                  type="button"
                  onClick={() => setEditing(w)}
                  className="w-full cursor-pointer rounded-2xl p-4 text-left transition-colors hover:bg-muted/40"
                >
                  <div className="flex items-baseline justify-between">
                    <h2 className="text-2xl font-bold uppercase">
                      {w.split} day
                    </h2>
                    <span className="text-sm text-muted-foreground">
                      {prettyDate(w.workout_date)}
                    </span>
                  </div>
                  <p className="tabular text-sm text-muted-foreground">
                    {timeStr(w.start_time)}–{timeStr(w.end_time)} ·{" "}
                    {w.calories_burned} kcal burned
                  </p>
                  {ws.length ? (
                    <ul className="mt-2 flex flex-col gap-1">
                      {ws.map((s) => (
                        <li
                          key={s.id}
                          className="tabular flex items-center justify-between text-sm"
                        >
                          <span className="flex items-center gap-1.5 font-semibold">
                            {s.exercise}
                            {prs.has(s.id) ? (
                              <span className="inline-flex items-center gap-0.5 rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] font-bold uppercase text-accent">
                                <Trophy className="size-3" aria-hidden /> PR
                              </span>
                            ) : null}
                          </span>
                          <span>
                            {s.weight} × {s.reps}{" "}
                            <span className="text-muted-foreground">
                              · e1RM {Math.round(s.e1rm)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </button>
              </Card>
            );
          })
        ) : null}
        {!loading && workouts.length > limit ? (
          <Button variant="secondary" onClick={() => setLimit(limit + 10)}>
            Show more ({workouts.length - limit} older)
          </Button>
        ) : null}
        {!loading && !workouts.length ? (
          <Empty
            icon={<Dumbbell className="size-10" />}
            title="No workouts yet"
            body="Log your session time and the top set of each key lift. GymPlate uses them to estimate calories burned, tag pre/post-workout meals and power your insights."
            action={
              <Button onClick={() => setEditing("new")}>
                Log first workout
              </Button>
            }
          />
        ) : null}
      </div>

      <Sheet
        open={editing !== null}
        title={editing === "new" ? "Log workout" : "Edit workout"}
        onClose={() => setEditing(null)}
      >
        {editing !== null ? (
          <WorkoutForm
            workout={editing === "new" ? null : editing}
            sets={
              editing === "new"
                ? []
                : sets.filter((s) => s.workout_id === editing.id)
            }
            known={[...new Set(sets.map((s) => s.exercise))]
              .filter((e) => !KEY_LIFTS.includes(e))
              .sort()}
            onDone={() => {
              setEditing(null);
              load();
            }}
          />
        ) : null}
      </Sheet>
    </>
  );
}

interface SetRow {
  key: string;
  exercise: string;
  custom?: boolean;
  weight: string;
  reps: string;
}

function WorkoutForm({
  workout,
  sets,
  known,
  onDone,
}: {
  workout: Workout | null;
  sets: LiftSet[];
  known: string[];
  onDone: () => void;
}) {
  const { db } = useApp();
  const [date, setDate] = useState(workout?.workout_date ?? today());
  const [start, setStart] = useState(
    workout ? hhmm(workout.start_time) : defaultStart(),
  );
  const [end, setEnd] = useState(workout ? hhmm(workout.end_time) : nowHHMM());
  const [split, setSplit] = useState(workout?.split ?? "Push");
  const [rows, setRows] = useState<SetRow[]>(
    sets.length
      ? sets.map((s) => ({
          key: s.id,
          exercise: s.exercise,
          weight: String(s.weight),
          reps: String(s.reps),
        }))
      : [
          {
            key: crypto.randomUUID(),
            exercise: suggest(workout?.split ?? "Push", []),
            weight: "",
            reps: "",
          },
        ],
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const minutes = (() => {
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    return eh * 60 + em - (sh * 60 + sm);
  })();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!(minutes > 0)) return setError("End time must be after start time.");
    const filled = rows
      .filter((r) => r.weight || r.reps)
      .map((r) => ({ ...r, exercise: r.exercise.trim() }));
    if (filled.some((r) => !r.exercise))
      return setError("Type a name for each custom exercise.");
    if (
      filled.some(
        (r) =>
          !(Number(r.weight) > 0) ||
          !(Number(r.reps) > 0) ||
          !Number.isInteger(Number(r.reps)),
      )
    )
      return setError(
        "Each set needs a weight above 0 and a whole number of reps.",
      );
    setBusy(true);
    setError(null);
    try {
      const weights = await db.list<WeighIn>("weigh_ins", {
        lte: ["weigh_date", date],
        order: ["weigh_date", "desc"],
        limit: 1,
      });
      const bw = weights[0]?.weight ?? 180;
      const payload = {
        workout_date: date,
        start_time: combine(date, start),
        end_time: combine(date, end),
        split,
        notes: null,
        calories_burned: liftingCalories(minutes, bw),
      };
      const w = workout
        ? await db.update<Workout>("workouts", workout.id, payload)
        : await db.insert<Workout>("workouts", payload);
      if (workout)
        await db.removeWhere("lift_sets", { workout_id: workout.id });
      if (filled.length)
        await db.insertMany<LiftSet>(
          "lift_sets",
          filled.map((r) => ({
            workout_id: w.id,
            exercise: r.exercise,
            weight: Number(r.weight),
            reps: Number(r.reps),
            e1rm: e1rm(Number(r.weight), Number(r.reps)),
          })),
        );
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function del() {
    if (!workout) return;
    setBusy(true);
    await db.removeWhere("lift_sets", { workout_id: workout.id });
    await db.remove("workouts", workout.id);
    onDone();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <SelectField
          label="Split"
          value={split}
          onChange={(e) => {
            const next = e.target.value;
            setSplit(next);
            // If no numbers are entered yet, re-suggest lifts that fit the new split
            if (rows.every((r) => !r.weight && !r.reps && !r.custom)) {
              const picked: string[] = [];
              setRows(
                rows.map((r) => {
                  const ex = suggest(next, picked);
                  picked.push(ex);
                  return { ...r, exercise: ex };
                }),
              );
            }
          }}
          options={SPLITS.map((s) => ({ value: s, label: s }))}
        />
        <Field
          label="Start"
          type="time"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <Field
          label="End"
          type="time"
          value={end}
          onChange={(e) => setEnd(e.target.value)}
          hint={minutes > 0 ? `${minutes} min` : undefined}
        />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 font-heading text-xl font-bold uppercase">
          Top sets
        </legend>
        <p className="-mt-2 text-sm text-muted-foreground">
          Your heaviest working set for each exercise. For pull-ups and dips,
          enter your bodyweight plus any added weight. Estimated 1RM uses the
          Epley formula.
        </p>
        {rows.map((r, i) => {
          const est =
            Number(r.weight) > 0 && Number(r.reps) > 0
              ? e1rm(Number(r.weight), Number(r.reps))
              : null;
          return (
            <div
              key={r.key}
              className="rounded-xl border border-border bg-background p-3"
            >
              <div className="flex items-end gap-2">
                <ExerciseSelect
                  label={`Exercise ${i + 1}`}
                  value={r.custom ? CUSTOM : r.exercise}
                  known={known}
                  onChange={(v) =>
                    setRows(
                      rows.map((x) =>
                        x.key === r.key
                          ? v === CUSTOM
                            ? { ...x, custom: true, exercise: "" }
                            : { ...x, custom: false, exercise: v }
                          : x,
                      ),
                    )
                  }
                />
                <IconButton
                  type="button"
                  label={`Remove exercise ${i + 1}`}
                  onClick={() => setRows(rows.filter((x) => x.key !== r.key))}
                >
                  <Trash2 className="size-5" aria-hidden />
                </IconButton>
              </div>
              {r.custom ? (
                <Field
                  className="mt-2"
                  label="Exercise name"
                  value={r.exercise}
                  placeholder="e.g. Belt Squat"
                  autoFocus
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.key === r.key
                          ? { ...x, exercise: e.target.value }
                          : x,
                      ),
                    )
                  }
                />
              ) : null}
              <div className="mt-2 grid grid-cols-3 items-end gap-2">
                <Field
                  label="Weight"
                  type="number"
                  inputMode="decimal"
                  suffix="lb"
                  value={r.weight}
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.key === r.key ? { ...x, weight: e.target.value } : x,
                      ),
                    )
                  }
                />
                <Field
                  label="Reps"
                  type="number"
                  inputMode="numeric"
                  value={r.reps}
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.key === r.key ? { ...x, reps: e.target.value } : x,
                      ),
                    )
                  }
                />
                <div className="pb-2 text-sm">
                  <p className="text-muted-foreground">e1RM</p>
                  <p className="tabular font-heading text-xl font-bold">
                    {est ? Math.round(est) : "—"}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        <Button
          type="button"
          variant="secondary"
          onClick={() =>
            setRows([
              ...rows,
              {
                key: crypto.randomUUID(),
                exercise: suggest(
                  split,
                  rows.map((r) => r.exercise),
                ),
                weight: "",
                reps: "",
              },
            ])
          }
        >
          <Plus className="size-5" aria-hidden /> Add exercise
        </Button>
      </fieldset>

      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        {workout ? (
          <Button
            type="button"
            variant="danger"
            onClick={del}
            className="flex-1"
          >
            Delete
          </Button>
        ) : null}
        <Button type="submit" loading={busy} className="flex-[2]">
          Save workout
        </Button>
      </div>
    </form>
  );
}

function defaultStart() {
  const d = new Date(Date.now() - 75 * 60000);
  return hhmm(d.toISOString());
}

/** Exercise dropdown grouped by muscle, with the user's own past exercises and a "type your own" option. */
function ExerciseSelect({
  label,
  value,
  known,
  onChange,
}: {
  label: string;
  value: string;
  known: string[];
  onChange: (v: string) => void;
}) {
  const id = useId();
  const inList =
    value === CUSTOM || KEY_LIFTS.includes(value) || known.includes(value);
  return (
    <div className="flex-1">
      <label
        htmlFor={id}
        className="mb-1 block text-sm font-medium text-muted-foreground"
      >
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 w-full cursor-pointer rounded-xl border border-border bg-surface px-3 text-foreground transition-colors focus:border-ring focus:outline-none"
      >
        {!inList ? <option value={value}>{value}</option> : null}
        {known.length ? (
          <optgroup label="Your exercises">
            {known.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </optgroup>
        ) : null}
        {Object.entries(EXERCISE_GROUPS).map(([group, list]) => (
          <optgroup key={group} label={group}>
            {list.map((ex) => (
              <option key={ex} value={ex}>
                {ex}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={CUSTOM}>+ Type your own…</option>
      </select>
    </div>
  );
}

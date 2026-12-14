"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Clock, Plus, Search, Star, Zap } from "lucide-react";
import { useApp } from "./AppProvider";
import { Button, Dot, Empty, ErrorText, Field, Segmented, SelectField, Sheet, Spinner, cx } from "./ui";
import { combine, hhmm, nowHHMM, today } from "@/lib/dates";
import { MEALS, type FoodItem, type FoodLog, type Meal } from "@/lib/types";

type Tab = "search" | "recent" | "mine" | "quick";

const mealLabel = (m: Meal) => m[0].toUpperCase() + m.slice(1);

/** Add-food flow: search USDA/Open Food Facts, recent foods, custom foods, or quick add — then pick servings, meal and time. */
export function FoodPicker({ open, date, meal, onClose, onAdded }: { open: boolean; date: string; meal: Meal; onClose: () => void; onAdded: () => void }) {
  const { db } = useApp();
  const [tab, setTab] = useState<Tab>("search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);
  const [recent, setRecent] = useState<FoodItem[]>([]);
  const [mine, setMine] = useState<FoodItem[]>([]);
  const [picked, setPicked] = useState<FoodItem | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setCreating(false);
    (async () => {
      const logs = await db.list<FoodLog>("food_logs", { order: ["logged_at", "desc"], limit: 300 });
      const seen = new Set<string>();
      const r: FoodItem[] = [];
      for (const l of logs) {
        if (l.source === "quick") continue;
        const k = `${l.name}|${l.brand ?? ""}|${l.serving_label}`;
        if (seen.has(k)) continue;
        seen.add(k);
        r.push({ source: l.source, source_id: l.source_id, name: l.name, brand: l.brand, serving_label: l.serving_label, calories: l.calories, protein: l.protein, carbs: l.carbs, fat: l.fat });
        if (r.length >= 25) break;
      }
      setRecent(r);
      setMine(await db.list<FoodItem>("foods", { order: ["name", "asc"] }));
    })();
  }, [open, db]);

  // Debounced search (600 ms, 3+ letters) so we don't call the APIs on every keystroke.
  useEffect(() => {
    if (tab !== "search" || q.trim().length < 3) {
      setResults([]);
      setSearchErr(null);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setSearching(true);
      setSearchErr(null);
      try {
        const res = await fetch(`/api/foods?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        const data = (await res.json()) as { results: FoodItem[]; errors: string[] };
        setResults(data.results);
        if (!data.results.length && data.errors.length) setSearchErr(`Food search couldn't get results. ${data.errors.join(". ")}. Try again in a minute, or use Recent, My foods or Quick add.`);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setSearchErr("Couldn't reach food search. Check your connection or use Quick add.");
      } finally {
        setSearching(false);
      }
    }, 600);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, tab]);

  const title = picked ? "Add food" : creating ? "New custom food" : `Add to ${mealLabel(meal)}`;

  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {picked ? (
        <ServingForm
          food={picked}
          date={date}
          initialMeal={meal}
          onBack={() => setPicked(null)}
          onSaved={() => {
            onAdded();
            onClose();
          }}
        />
      ) : creating ? (
        <CustomFoodForm
          onCancel={() => setCreating(false)}
          onSaved={(f) => {
            setMine((m) => [...m, f]);
            setCreating(false);
            setPicked(f);
          }}
        />
      ) : (
        <div className="flex flex-col gap-3">
          <Segmented
            label="Find food by"
            value={tab}
            onChange={setTab}
            options={[
              { value: "search", label: "Search" },
              { value: "recent", label: "Recent" },
              { value: "mine", label: "My foods" },
              { value: "quick", label: "Quick add" },
            ]}
          />
          {tab === "search" ? (
            <>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
                <label htmlFor="food-q" className="sr-only">
                  Search foods
                </label>
                <input
                  id="food-q"
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="e.g. chicken breast, greek yogurt"
                  autoComplete="off"
                  className="min-h-12 w-full rounded-xl border border-border bg-background pl-10 pr-3 focus:border-ring focus:outline-none"
                />
              </div>
              <p className="text-xs text-muted-foreground">Results from USDA FoodData Central and Open Food Facts.</p>
              {searching ? <Spinner label="Searching" /> : null}
              <ErrorText>{searchErr}</ErrorText>
              {!searching && q.trim().length >= 3 && !results.length && !searchErr ? <p className="py-4 text-center text-sm text-muted-foreground">No matches. Try a simpler term, or create a custom food.</p> : null}
              <FoodList foods={results} onPick={setPicked} />
            </>
          ) : null}
          {tab === "recent" ? (
            recent.length ? <FoodList foods={recent} onPick={setPicked} /> : <Empty icon={<Clock className="size-10" />} title="No recent foods" body="Foods you log will show up here for one-tap re-logging." />
          ) : null}
          {tab === "mine" ? (
            <>
              <Button variant="secondary" onClick={() => setCreating(true)}>
                <Plus className="size-5" aria-hidden /> Create custom food
              </Button>
              {mine.length ? <FoodList foods={mine} onPick={setPicked} /> : <Empty icon={<Star className="size-10" />} title="No custom foods yet" body="Save foods you eat often, like your go-to protein shake." />}
            </>
          ) : null}
          {tab === "quick" ? <QuickAdd date={date} meal={meal} onSaved={() => { onAdded(); onClose(); }} /> : null}
        </div>
      )}
    </Sheet>
  );
}

function FoodList({ foods, onPick }: { foods: FoodItem[]; onPick: (f: FoodItem) => void }) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {foods.map((f, i) => (
        <li key={`${f.source}-${f.source_id ?? f.id ?? f.name}-${i}`}>
          <button type="button" onClick={() => onPick(f)} className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2 text-left transition-colors hover:bg-muted/50">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{f.name}</p>
              <p className="truncate text-sm text-muted-foreground">
                {f.brand ? `${f.brand} · ` : ""}
                {f.serving_label} · P {f.protein} · C {f.carbs} · F {f.fat}
              </p>
            </div>
            <span className="tabular font-semibold">{f.calories}</span>
            <span className="text-xs text-muted-foreground">kcal</span>
            <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ServingForm({
  food,
  date,
  initialMeal,
  existing,
  onBack,
  onSaved,
  onDelete,
}: {
  food: FoodItem;
  date: string;
  initialMeal: Meal;
  existing?: FoodLog;
  onBack?: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const { db } = useApp();
  const [servings, setServings] = useState(String(existing?.servings ?? 1));
  const [meal, setMeal] = useState<Meal>(existing?.meal ?? initialMeal);
  const [time, setTime] = useState(existing ? hhmm(existing.logged_at) : date === today() ? nowHHMM() : defaultTime(initialMeal));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = Number(servings);
  const ok = n > 0 && n <= 50;
  const scaled = useMemo(() => {
    const k = ok ? n : 0;
    return { cal: Math.round(food.calories * k), p: Math.round(food.protein * k), c: Math.round(food.carbs * k), f: Math.round(food.fat * k) };
  }, [food, n, ok]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!ok) return setError("Servings must be more than 0.");
    setBusy(true);
    setError(null);
    try {
      const logged_at = combine(date, time);
      if (existing) await db.update<FoodLog>("food_logs", existing.id, { servings: n, meal, logged_at });
      else
        await db.insert<FoodLog>("food_logs", {
          log_date: date,
          logged_at,
          meal,
          servings: n,
          source: food.source,
          source_id: food.source_id ?? null,
          name: food.name,
          brand: food.brand ?? null,
          serving_label: food.serving_label,
          calories: food.calories,
          protein: food.protein,
          carbs: food.carbs,
          fat: food.fat,
        });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4" noValidate>
      <div>
        <p className="text-xl font-semibold">{food.name}</p>
        <p className="text-sm text-muted-foreground">
          {food.brand ? `${food.brand} · ` : ""}1 serving = {food.serving_label}
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2 rounded-2xl bg-background p-3 text-center">
        <Stat label="kcal" value={scaled.cal} className="text-primary" />
        <Stat label="Protein" value={`${scaled.p} g`} dot="protein" />
        <Stat label="Carbs" value={`${scaled.c} g`} dot="carbs" />
        <Stat label="Fat" value={`${scaled.f} g`} dot="fat" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Servings" type="number" inputMode="decimal" step="0.25" min="0.25" value={servings} onChange={(e) => setServings(e.target.value)} error={!ok ? "Enter a number above 0" : null} />
        <Field label="Time eaten" type="time" value={time} onChange={(e) => setTime(e.target.value)} hint="Used for pre/post-workout tags" />
      </div>
      <SelectField label="Meal" value={meal} onChange={(e) => setMeal(e.target.value as Meal)} options={MEALS.map((m) => ({ value: m, label: mealLabel(m) }))} />
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        {onBack ? (
          <Button type="button" variant="secondary" onClick={onBack} className="flex-1">
            Back
          </Button>
        ) : null}
        {onDelete ? (
          <Button type="button" variant="danger" onClick={onDelete} className="flex-1">
            Delete
          </Button>
        ) : null}
        <Button type="submit" loading={busy} className="flex-[2]">
          {existing ? "Save changes" : "Add to diary"}
        </Button>
      </div>
    </form>
  );
}

function Stat({ label, value, className, dot }: { label: string; value: string | number; className?: string; dot?: "protein" | "carbs" | "fat" }) {
  return (
    <div>
      <p className={cx("tabular font-heading text-2xl font-bold", className)}>{value}</p>
      <p className="text-xs text-muted-foreground">
        {dot ? <Dot color={dot} /> : null}
        {label}
      </p>
    </div>
  );
}

function defaultTime(meal: Meal) {
  return { breakfast: "08:00", lunch: "12:30", dinner: "18:30", snacks: "15:30" }[meal];
}

function QuickAdd({ date, meal, onSaved }: { date: string; meal: Meal; onSaved: () => void }) {
  const { db } = useApp();
  const [v, setV] = useState({ calories: "", protein: "", carbs: "", fat: "" });
  const [time, setTime] = useState(date === today() ? nowHHMM() : defaultTime(meal));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const cal = Number(v.calories);
    if (!(cal > 0)) return setError("Enter calories.");
    setBusy(true);
    try {
      await db.insert<FoodLog>("food_logs", {
        log_date: date,
        logged_at: combine(date, time),
        meal,
        servings: 1,
        source: "quick",
        name: "Quick add",
        serving_label: "1 entry",
        calories: cal,
        protein: Number(v.protein) || 0,
        carbs: Number(v.carbs) || 0,
        fat: Number(v.fat) || 0,
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Zap className="size-4 text-primary" aria-hidden /> Log calories and macros without picking a food.
      </p>
      <Field label="Calories" type="number" inputMode="numeric" suffix="kcal" value={v.calories} onChange={(e) => setV({ ...v, calories: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <Field label="Protein" type="number" inputMode="decimal" suffix="g" value={v.protein} onChange={(e) => setV({ ...v, protein: e.target.value })} />
        <Field label="Carbs" type="number" inputMode="decimal" suffix="g" value={v.carbs} onChange={(e) => setV({ ...v, carbs: e.target.value })} />
        <Field label="Fat" type="number" inputMode="decimal" suffix="g" value={v.fat} onChange={(e) => setV({ ...v, fat: e.target.value })} />
      </div>
      <Field label="Time eaten" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <ErrorText>{error}</ErrorText>
      <Button type="submit" loading={busy}>
        Add to {mealLabel(meal)}
      </Button>
    </form>
  );
}

function CustomFoodForm({ onCancel, onSaved }: { onCancel: () => void; onSaved: (f: FoodItem) => void }) {
  const { db } = useApp();
  const [v, setV] = useState({ name: "", brand: "", serving_label: "1 serving", calories: "", protein: "", carbs: "", fat: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!v.name.trim()) return setError("Give the food a name.");
    if (!(Number(v.calories) >= 0) || v.calories === "") return setError("Enter calories per serving.");
    setBusy(true);
    try {
      const f = await db.insert<FoodItem>("foods", {
        source: "custom",
        name: v.name.trim(),
        brand: v.brand.trim() || null,
        serving_label: v.serving_label.trim() || "1 serving",
        calories: Number(v.calories),
        protein: Number(v.protein) || 0,
        carbs: Number(v.carbs) || 0,
        fat: Number(v.fat) || 0,
      });
      onSaved(f);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-3" noValidate>
      <Field label="Name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="e.g. Post-workout shake" />
      <Field label="Brand (optional)" value={v.brand} onChange={(e) => setV({ ...v, brand: e.target.value })} />
      <Field label="Serving size" value={v.serving_label} onChange={(e) => setV({ ...v, serving_label: e.target.value })} placeholder="e.g. 1 scoop (32 g)" />
      <Field label="Calories per serving" type="number" inputMode="numeric" suffix="kcal" value={v.calories} onChange={(e) => setV({ ...v, calories: e.target.value })} />
      <div className="grid grid-cols-3 gap-2">
        <Field label="Protein" type="number" inputMode="decimal" suffix="g" value={v.protein} onChange={(e) => setV({ ...v, protein: e.target.value })} />
        <Field label="Carbs" type="number" inputMode="decimal" suffix="g" value={v.carbs} onChange={(e) => setV({ ...v, carbs: e.target.value })} />
        <Field label="Fat" type="number" inputMode="decimal" suffix="g" value={v.fat} onChange={(e) => setV({ ...v, fat: e.target.value })} />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex gap-2">
        <Button type="button" variant="secondary" onClick={onCancel} className="flex-1">
          Cancel
        </Button>
        <Button type="submit" loading={busy} className="flex-[2]">
          Save food
        </Button>
      </div>
    </form>
  );
}

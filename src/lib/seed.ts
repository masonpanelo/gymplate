import type { Store } from "./store";
import { e1rm, liftingCalories, weightTrend } from "./calc";
import { addDays, combine, parseDate, today } from "./dates";
import type { FoodLog, LiftSet, Meal, Phase, Profile, Supplement, Workout } from "./types";

/**
 * Loads ~8 weeks of realistic sample data for the signed-in user (for demos and testing).
 * Replaces the user's existing diary, workouts, weigh-ins and supplement logs. Custom foods, supplements list and photos are kept.
 */

type F = Omit<FoodLog, "id" | "log_date" | "logged_at" | "meal" | "servings">;
const food = (name: string, serving_label: string, calories: number, protein: number, carbs: number, fat: number, brand: string | null = null): F => ({
  source: "usda",
  source_id: null,
  name,
  brand,
  serving_label,
  calories,
  protein,
  carbs,
  fat,
});

const LIB = {
  oats: food("Oats, Rolled, Dry", "80 g", 303, 10.5, 54, 5.2),
  eggs: food("Egg, Whole, Cooked, Scrambled", "2 large (122 g)", 182, 12.2, 2.4, 13.4),
  banana: food("Bananas, Raw", "1 medium (118 g)", 105, 1.3, 27, 0.4),
  yogurt: food("Greek Yogurt, Plain, Nonfat", "1 cup (227 g)", 134, 23, 8, 0.9),
  whey: food("Whey Protein Isolate", "1 scoop (32 g)", 120, 25, 2, 1, "Optimum Nutrition"),
  chicken: food("Chicken Breast, Grilled", "6 oz (170 g)", 280, 53, 0, 6),
  rice: food("Rice, White, Cooked", "1 cup (158 g)", 205, 4.3, 45, 0.4),
  beef: food("Ground Beef 93/7, Cooked", "5 oz (142 g)", 240, 32, 0, 12),
  potato: food("Potato, Baked, Flesh and Skin", "1 medium (173 g)", 161, 4.3, 37, 0.2),
  salmon: food("Salmon, Atlantic, Cooked", "5 oz (142 g)", 292, 31, 0, 18),
  pasta: food("Pasta, Cooked, Enriched", "1.5 cups (210 g)", 330, 12, 65, 2),
  bagel: food("Bagel, Plain", "1 bagel (105 g)", 277, 11, 55, 1.4),
  pb: food("Peanut Butter, Smooth", "2 tbsp (32 g)", 190, 7, 7, 16),
  broccoli: food("Broccoli, Cooked", "1 cup (156 g)", 55, 3.7, 11, 0.6),
  bar: food("Protein Bar, Chocolate Chip Cookie Dough", "1 bar (60 g)", 210, 21, 25, 8, "Quest"),
  milk: food("Milk, 2%", "1 cup (244 g)", 122, 8, 12, 4.8),
  tortilla: food("Burrito Bowl, Chicken", "1 bowl", 690, 48, 78, 20, "Chipotle"),
};

// Small seeded PRNG so sample data is the same every time it's loaded.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export async function loadSampleData(db: Store, profile: Profile, days = 56) {
  const uid = (await db.getUser())!.id;
  for (const t of ["lift_sets", "workouts", "food_logs", "weigh_ins", "supplement_logs"] as const) await db.removeWhere(t, { user_id: uid });

  const rand = rng(325);
  const end = today();
  const start = addDays(end, -(days - 1));
  const startWeight = 178;

  // Weigh-ins: bulking ~0.45 lb/week with daily water noise and occasional salty-meal spikes
  const weighIns = [];
  for (let i = 0; i < days; i++) {
    if (rand() < 0.1) continue; // missed weigh-ins happen
    const d = addDays(start, i);
    const spike = rand() < 0.08 ? 1.5 + rand() * 1.5 : 0;
    weighIns.push({ weigh_date: d, weight: Math.round((startWeight + (i / 7) * 0.45 + (rand() - 0.5) * 2.2 + spike) * 10) / 10 });
  }

  // Workouts: Mon Push, Tue Pull, Thu Legs, Sat Upper at ~5 pm
  const plan: Record<number, { split: string; lifts: { ex: string; base: number; reps: number }[] }> = {
    1: { split: "Push", lifts: [{ ex: "Bench Press", base: 225, reps: 5 }, { ex: "Overhead Press", base: 135, reps: 6 }] },
    2: { split: "Pull", lifts: [{ ex: "Deadlift", base: 365, reps: 3 }, { ex: "Barbell Row", base: 185, reps: 8 }] },
    4: { split: "Legs", lifts: [{ ex: "Squat", base: 295, reps: 5 }, { ex: "Romanian Deadlift", base: 225, reps: 8 }] },
    6: { split: "Upper", lifts: [{ ex: "Bench Press", base: 215, reps: 6 }, { ex: "Barbell Row", base: 175, reps: 10 }] },
  };

  // Food: a base day plus a carb level that varies day to day (some days rice + pasta + bagel, some days lighter)
  const logs: Partial<FoodLog>[] = [];
  const add = (d: string, meal: Meal, time: string, f: F, servings = 1) => logs.push({ ...f, log_date: d, logged_at: combine(d, time), meal, servings });
  for (let i = -1; i < days; i++) {
    const d = addDays(start, i);
    if (d > end) break;
    const dow = parseDate(d).getDay();
    const training = !!plan[dow];
    const carbDay = rand(); // 0 = low carb day, 1 = high carb day
    add(d, "breakfast", "07:45", LIB.oats, carbDay > 0.5 ? 1.25 : 0.75);
    add(d, "breakfast", "07:45", LIB.eggs);
    if (carbDay > 0.4) add(d, "breakfast", "07:50", LIB.banana);
    add(d, "lunch", "12:30", rand() < 0.3 ? LIB.tortilla : LIB.chicken);
    if (rand() < 0.7) add(d, "lunch", "12:30", LIB.rice, carbDay > 0.6 ? 2 : 1);
    add(d, "snacks", "15:30", rand() < 0.5 ? LIB.yogurt : LIB.bar);
    if (training) {
      if (carbDay > 0.5) add(d, "snacks", "15:45", LIB.bagel);
      add(d, "snacks", "18:45", LIB.whey); // post-workout shake
      add(d, "snacks", "18:45", LIB.banana);
    }
    const dinner = [LIB.beef, LIB.salmon, LIB.chicken][Math.floor(rand() * 3)];
    add(d, "dinner", "19:30", dinner);
    add(d, "dinner", "19:30", carbDay > 0.55 ? LIB.pasta : LIB.potato, carbDay > 0.8 ? 1.5 : 1);
    add(d, "dinner", "19:30", LIB.broccoli);
    if (rand() < 0.5) add(d, "snacks", "21:30", LIB.pb);
    if (rand() < 0.5) add(d, "snacks", "21:30", LIB.milk);
  }

  const trend = weightTrend(weighIns);
  const bwOn = (d: string) => [...trend].reverse().find((p) => p.date <= d)?.trend ?? startWeight;

  // Lift performance: steady progression + a real (simulated) boost from carbs eaten in the prior 24 h + noise.
  const workouts: Workout[] = [];
  const sets: Partial<LiftSet>[] = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    const p = plan[parseDate(d).getDay()];
    if (!p) continue;
    const startT = combine(d, `17:${String(Math.floor(rand() * 4) * 10).padStart(2, "0")}`);
    const minutes = 60 + Math.floor(rand() * 30);
    const endT = new Date(new Date(startT).getTime() + minutes * 60000).toISOString();
    const t0 = new Date(startT).getTime();
    const carbs = logs
      .filter((l) => {
        const t = new Date(l.logged_at!).getTime();
        return t < t0 && t >= t0 - 24 * 3600000;
      })
      .reduce((a, l) => a + l.carbs! * l.servings!, 0);
    const w: Workout = {
      id: crypto.randomUUID(),
      workout_date: d,
      start_time: startT,
      end_time: endT,
      split: p.split,
      notes: null,
      calories_burned: liftingCalories(minutes, bwOn(d)),
    };
    workouts.push(w);
    for (const l of p.lifts) {
      const progress = 1 + (i / 7) * 0.006; // ~0.6% stronger per week
      const fuel = 1 + ((carbs - 330) / 100) * 0.018; // ~1.8% per 100 g carbs
      const noise = 1 + (rand() - 0.5) * 0.03;
      const weight = Math.round((l.base * progress * fuel * noise) / 5) * 5;
      sets.push({ workout_id: w.id, exercise: l.ex, weight, reps: l.reps, e1rm: e1rm(weight, l.reps) });
    }
  }

  // Supplements: most days
  const supps = await db.list<Supplement>("supplements");
  const suppLogs = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(start, i);
    for (const s of supps) if (rand() < 0.85) suppLogs.push({ supplement_id: s.id, log_date: d, taken_at: combine(d, s.sort === 2 ? "16:30" : "08:00") });
  }

  // Nothing later than right now (today's dinner shouldn't already be logged at 3 pm)
  const now = new Date().toISOString();
  const pastWorkouts = workouts.filter((w) => w.end_time <= now);
  const keep = new Set(pastWorkouts.map((w) => w.id));
  await db.insertMany("weigh_ins", weighIns);
  await db.insertMany("food_logs", logs.filter((l) => l.logged_at! <= now));
  await db.insertMany("workouts", pastWorkouts);
  await db.insertMany("lift_sets", sets.filter((s) => keep.has(s.workout_id!)));
  await db.insertMany("supplement_logs", suppLogs.filter((s) => s.taken_at <= now));

  // Current phase starts with the sample data, and targets reflect the bulk
  const phases = await db.list<Phase>("phases", { eq: { end_date: null } });
  if (phases[0]) await db.update<Phase>("phases", phases[0].id, { start_date: start });
  await db.update<Profile>("profiles", profile.id, { last_adjustment_at: null });
}

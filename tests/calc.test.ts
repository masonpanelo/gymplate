// Run with: npm test   (Node's built-in test runner; no extra packages)
import { test } from "node:test";
import assert from "node:assert/strict";
import { adjustmentSuggestion, bmr, computeTargets, e1rm, findPRs, insight, sessionPoints, timingTag, totals, weeklyRate, weightTrend } from "../src/lib/calc";
import { normalizeOff, normalizeUsda } from "../src/lib/foodSearch";
import { addDays } from "../src/lib/dates";
import type { FoodLog, LiftSet, Workout } from "../src/lib/types";

test("Mifflin-St Jeor BMR matches the published formula", () => {
  // 80 kg, 180 cm, 25 y male: 10*80 + 6.25*180 - 5*25 + 5 = 1805
  assert.ok(Math.abs(bmr("male", 80 / 0.45359237, 180 / 2.54, 25) - 1805) < 0.01);
  assert.ok(Math.abs(bmr("female", 80 / 0.45359237, 180 / 2.54, 25) - 1639) < 0.01);
});

test("targets: surplus for bulk, deficit for cut, macros add up", () => {
  const base = { sex: "male" as const, weightLb: 180, heightIn: 70, age: 21, activity: "moderate" as const };
  const bulk = computeTargets({ ...base, phase: "bulk", targetRate: 0.5 });
  const cut = computeTargets({ ...base, phase: "cut", targetRate: -1 });
  const maint = computeTargets({ ...base, phase: "maintain", targetRate: 0 });
  assert.equal(bulk.calorie_target - maint.calorie_target, 250);
  assert.equal(maint.calorie_target - cut.calorie_target, 500);
  assert.equal(cut.protein_g, 180);
  assert.equal(bulk.protein_g, 144);
  const kcal = bulk.protein_g * 4 + bulk.carbs_g * 4 + bulk.fat_g * 9;
  assert.ok(Math.abs(kcal - bulk.calorie_target) < 10);
});

test("Epley e1RM", () => {
  assert.equal(e1rm(225, 5), 262.5);
  assert.equal(e1rm(315, 1), 315);
  assert.equal(e1rm(0, 5), 0);
});

test("totals multiply by servings", () => {
  const t = totals([
    { calories: 100, protein: 10, carbs: 5, fat: 2, servings: 2 },
    { calories: 50, protein: 1, carbs: 10, fat: 0, servings: 0.5 },
  ]);
  assert.deepEqual(t, { calories: 225, protein: 20.5, carbs: 15, fat: 4 });
});

test("pre/post-workout tagging uses a 2-hour window", () => {
  const w = [{ start_time: "2026-11-02T17:00:00.000Z", end_time: "2026-11-02T18:15:00.000Z" }];
  assert.equal(timingTag("2026-11-02T15:30:00.000Z", w), "pre");
  assert.equal(timingTag("2026-11-02T14:30:00.000Z", w), null);
  assert.equal(timingTag("2026-11-02T18:45:00.000Z", w), "post");
  assert.equal(timingTag("2026-11-02T21:00:00.000Z", w), null);
});

test("PRs only flag sets that beat an earlier best", () => {
  const ws = new Map([
    ["a", { start_time: "2026-01-01T00:00:00Z" }],
    ["b", { start_time: "2026-01-03T00:00:00Z" }],
    ["c", { start_time: "2026-01-05T00:00:00Z" }],
  ]);
  const sets = [
    { id: "1", workout_id: "a", exercise: "Bench Press", weight: 200, reps: 5, e1rm: 233.3 },
    { id: "2", workout_id: "b", exercise: "Bench Press", weight: 205, reps: 5, e1rm: 239.2 },
    { id: "3", workout_id: "c", exercise: "Bench Press", weight: 200, reps: 5, e1rm: 233.3 },
  ] as LiftSet[];
  assert.deepEqual([...findPRs(sets, ws)], ["2"]);
});

test("trend weight smooths a one-day spike", () => {
  const days = Array.from({ length: 10 }, (_, i) => ({ weigh_date: addDays("2026-11-01", i), weight: 180 }));
  days[5].weight = 184; // salty dinner
  const t = weightTrend(days);
  assert.equal(t[4].trend, 180);
  assert.ok(t[5].trend < 180.5, `trend moved only ${t[5].trend - 180} lb`);
});

test("weekly rate recovers a steady gain", () => {
  const w = Array.from({ length: 42 }, (_, i) => ({ weigh_date: addDays("2026-10-01", i), weight: 180 + (i / 7) * 0.5 }));
  const r = weeklyRate(weightTrend(w), addDays("2026-10-01", 41));
  assert.ok(r !== null && Math.abs(r - 0.5) < 0.1, `rate ${r}`);
  assert.equal(weeklyRate(weightTrend(w.slice(0, 3)), "2026-10-03"), null);
});

test("adjustment suggestion only after 2 weeks off target, ±100–200 kcal", () => {
  const start = "2026-09-01";
  const fast = Array.from({ length: 56 }, (_, i) => ({ weigh_date: addDays(start, i), weight: 180 + (i / 7) * 1.5 }));
  const end = addDays(start, 55);
  const s = adjustmentSuggestion(weightTrend(fast), end, { target_rate: 0.5, phase: "bulk", last_adjustment_at: null });
  assert.ok(s);
  assert.ok(s.deltaCalories <= -100 && s.deltaCalories >= -200, String(s.deltaCalories));
  const onTarget = Array.from({ length: 56 }, (_, i) => ({ weigh_date: addDays(start, i), weight: 180 + (i / 7) * 0.5 }));
  assert.equal(adjustmentSuggestion(weightTrend(onTarget), end, { target_rate: 0.5, phase: "bulk", last_adjustment_at: null }), null);
  // Recently adjusted: stay quiet for 14 days
  assert.equal(adjustmentSuggestion(weightTrend(fast), end, { target_rate: 0.5, phase: "bulk", last_adjustment_at: addDays(end, -3) + "T12:00:00Z" }), null);
});

test("insights detect a carb effect and need 6 sessions", () => {
  const workouts: Workout[] = [];
  const sets: LiftSet[] = [];
  const logs: FoodLog[] = [];
  for (let i = 0; i < 10; i++) {
    const day = addDays("2026-10-01", i * 3);
    const start = `${day}T17:00:00.000Z`;
    const high = i % 2 === 0;
    workouts.push({ id: `w${i}`, workout_date: day, start_time: start, end_time: `${day}T18:00:00.000Z`, split: "Push", notes: null, calories_burned: 300 });
    const w = high ? 235 : 225;
    sets.push({ id: `s${i}`, workout_id: `w${i}`, exercise: "Bench Press", weight: w, reps: 5, e1rm: e1rm(w, 5) });
    logs.push({ id: `l${i}`, log_date: day, logged_at: `${day}T12:00:00.000Z`, meal: "lunch", servings: 1, source: "quick", name: "x", serving_label: "1", calories: 500, protein: 30, carbs: high ? 400 : 150, fat: 10 });
  }
  const pts = sessionPoints("Bench Press", "carbs", 24, workouts, sets, logs);
  assert.equal(pts.length, 10);
  const r = insight(pts);
  assert.ok(r && r.diff > 2, JSON.stringify(r));
  assert.equal(insight(pts.slice(0, 5)), null);
});

test("USDA normalizer: per-100 g generic and per-serving branded", () => {
  const generic = normalizeUsda({
    fdcId: 171477,
    description: "CHICKEN, BROILERS OR FRYERS, BREAST, MEAT ONLY, COOKED, ROASTED",
    dataType: "SR Legacy",
    foodNutrients: [
      { nutrientId: 1008, value: 165 },
      { nutrientId: 1003, value: 31.02 },
      { nutrientId: 1005, value: 0 },
      { nutrientId: 1004, value: 3.57 },
    ],
  })!;
  assert.equal(generic.serving_label, "100 g");
  assert.equal(generic.calories, 165);
  assert.equal(generic.protein, 31);
  assert.equal(generic.name, "Chicken, Broilers Or Fryers, Breast, Meat Only, Cooked, Roasted");
  const branded = normalizeUsda({
    fdcId: 1,
    description: "Greek Yogurt",
    dataType: "Branded",
    brandOwner: "Chobani",
    servingSize: 150,
    servingSizeUnit: "g",
    householdServingFullText: "1 container",
    foodNutrients: [
      { nutrientId: 1008, value: 60 },
      { nutrientId: 1003, value: 10 },
      { nutrientId: 1005, value: 4 },
      { nutrientId: 1004, value: 0 },
    ],
  })!;
  assert.equal(branded.serving_label, "1 container (150 g)");
  assert.equal(branded.calories, 90);
  assert.equal(branded.protein, 15);
  // Foundation foods sometimes report energy only as Atwater (2047)
  assert.equal(normalizeUsda({ fdcId: 2, description: "Egg", dataType: "Foundation", foodNutrients: [{ nutrientId: 2047, value: 143 }] })!.calories, 143);
  assert.equal(normalizeUsda({ fdcId: 3, description: "Water", foodNutrients: [] }), null);
});

test("Open Food Facts normalizer prefers per-serving values", () => {
  const p = normalizeOff({
    code: "123",
    product_name: "Protein Bar",
    brands: "Quest, Quest Nutrition",
    serving_size: "60 g",
    nutriments: { "energy-kcal_serving": 210, proteins_serving: 21, carbohydrates_serving: 25, fat_serving: 8, "energy-kcal_100g": 350 },
  })!;
  assert.equal(p.serving_label, "60 g");
  assert.equal(p.calories, 210);
  assert.equal(p.brand, "Quest");
  const q = normalizeOff({ product_name: "Oats", nutriments: { "energy-kcal_100g": "379", proteins_100g: 13 } })!;
  assert.equal(q.serving_label, "100 g");
  assert.equal(q.calories, 379);
  assert.equal(normalizeOff({ product_name: "", nutriments: {} }), null);
});

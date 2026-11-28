export type Sex = "male" | "female";
export type PhaseType = "bulk" | "cut" | "maintain";
export type Meal = "breakfast" | "lunch" | "dinner" | "snacks";
export const MEALS: Meal[] = ["breakfast", "lunch", "dinner", "snacks"];

export type Activity = "sedentary" | "light" | "moderate" | "very" | "extra";

export interface Profile {
  id: string;
  name: string;
  sex: Sex;
  age: number;
  height_in: number;
  activity: Activity;
  training_days: number;
  phase: PhaseType;
  target_rate: number; // lb per week, signed (+ gain, - loss)
  calorie_target: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  last_adjustment_at: string | null;
}

export interface Phase {
  id: string;
  user_id?: string;
  type: PhaseType;
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  target_rate: number;
}

/** A food as returned by search, saved as a custom food, or copied into a log. Macros are per serving. */
export interface FoodItem {
  id?: string;
  source: "usda" | "off" | "custom" | "quick";
  source_id?: string | null;
  name: string;
  brand?: string | null;
  serving_label: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface FoodLog extends FoodItem {
  id: string;
  user_id?: string;
  log_date: string;
  logged_at: string; // ISO timestamp
  meal: Meal;
  servings: number;
}

export interface Supplement {
  id: string;
  user_id?: string;
  name: string;
  dose: string;
  sort: number;
}

export interface SupplementLog {
  id: string;
  user_id?: string;
  supplement_id: string;
  log_date: string;
  taken_at: string;
}

export interface Workout {
  id: string;
  user_id?: string;
  workout_date: string;
  start_time: string; // ISO
  end_time: string; // ISO
  split: string;
  notes: string | null;
  calories_burned: number;
}

export interface LiftSet {
  id: string;
  user_id?: string;
  workout_id: string;
  exercise: string;
  weight: number;
  reps: number;
  e1rm: number;
}

export interface WeighIn {
  id: string;
  user_id?: string;
  weigh_date: string;
  weight: number;
}

export interface Photo {
  id: string;
  user_id?: string;
  taken_on: string;
  pose: "front" | "side" | "back";
  phase_id: string | null;
  storage_path: string;
}

export const KEY_LIFTS = [
  "Bench Press",
  "Squat",
  "Deadlift",
  "Overhead Press",
  "Barbell Row",
  "Incline Bench Press",
  "Romanian Deadlift",
  "Pull-up (weighted)",
];

export const SPLITS = ["Push", "Pull", "Legs", "Upper", "Lower", "Full Body", "Other"];

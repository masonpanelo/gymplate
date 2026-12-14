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

/** Exercise library, grouped by muscle group. Names used by sample data (Bench Press, Squat, ...) must stay the same. */
export const EXERCISE_GROUPS: Record<string, string[]> = {
  Chest: [
    "Bench Press",
    "Incline Dumbbell Press",
    "Dip",
    "Cable Fly",
    "Incline Bench Press",
    "Dumbbell Bench Press",
    "Close-Grip Bench Press",
    "Paused Bench Press",
    "Decline Bench Press",
    "Machine Chest Press",
    "Smith Machine Bench Press",
    "Dumbbell Fly",
    "Pec Deck",
  ],
  Back: [
    "Deadlift",
    "Barbell Row",
    "Lat Pulldown",
    "Pull-up",
    "Seated Cable Row",
    "Dumbbell Row",
    "Chin-up",
    "T-Bar Row",
    "Chest-Supported Row",
    "Pendlay Row",
    "Machine Row",
    "Close-Grip Lat Pulldown",
    "Rack Pull",
    "Straight-Arm Pulldown",
    "Shrug",
  ],
  Shoulders: [
    "Overhead Press",
    "Lateral Raise",
    "Face Pull",
    "Seated Dumbbell Press",
    "Rear Delt Fly",
    "Cable Lateral Raise",
    "Arnold Press",
    "Push Press",
    "Machine Shoulder Press",
    "Front Raise",
    "Reverse Pec Deck",
    "Upright Row",
  ],
  Arms: [
    "Barbell Curl",
    "Triceps Pushdown",
    "Hammer Curl",
    "Skull Crusher",
    "EZ-Bar Curl",
    "Overhead Triceps Extension",
    "Dumbbell Curl",
    "Preacher Curl",
    "Incline Dumbbell Curl",
    "Cable Curl",
    "JM Press",
    "Wrist Curl",
  ],
  "Legs & Glutes": [
    "Squat",
    "Romanian Deadlift",
    "Leg Press",
    "Lying Leg Curl",
    "Leg Extension",
    "Standing Calf Raise",
    "Bulgarian Split Squat",
    "Hip Thrust",
    "Front Squat",
    "Hack Squat",
    "Seated Leg Curl",
    "Walking Lunge",
    "Goblet Squat",
    "Paused Squat",
    "Box Squat",
    "Sumo Deadlift",
    "Trap Bar Deadlift",
    "Stiff-Leg Deadlift",
    "Good Morning",
    "Glute Bridge",
    "Hip Abduction",
    "Hip Adduction",
    "Seated Calf Raise",
  ],
  Core: [
    "Cable Crunch",
    "Hanging Leg Raise",
    "Weighted Decline Sit-up",
    "Ab Machine Crunch",
    "Cable Woodchopper",
  ],
};

export const KEY_LIFTS = Object.values(EXERCISE_GROUPS).flat();

export const SPLITS = [
  "Push",
  "Pull",
  "Legs",
  "Upper",
  "Lower",
  "Full Body",
  "Chest",
  "Back",
  "Shoulders",
  "Arms",
  "Glutes",
  "Core",
  "Other",
];

/** Which exercise groups to suggest first when adding a lift to a given split. */
export const SPLIT_GROUPS: Record<string, string[]> = {
  Push: ["Chest", "Shoulders"],
  Pull: ["Back"],
  Legs: ["Legs & Glutes"],
  Upper: ["Chest", "Back", "Shoulders", "Arms"],
  Lower: ["Legs & Glutes"],
  "Full Body": ["Legs & Glutes", "Chest", "Back"],
  Chest: ["Chest"],
  Back: ["Back"],
  Shoulders: ["Shoulders"],
  Arms: ["Arms"],
  Glutes: ["Legs & Glutes"],
  Core: ["Core"],
};

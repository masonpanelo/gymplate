"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import type { FoodLog, Supplement, SupplementLog, Workout } from "./types";

/** Everything the diary and dashboard need for one date. */
export function useDay(date: string) {
  const { db } = useApp();
  const [logs, setLogs] = useState<FoodLog[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [taken, setTaken] = useState<SupplementLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [l, w, s, t] = await Promise.all([
        db.list<FoodLog>("food_logs", { eq: { log_date: date }, order: ["logged_at", "asc"] }),
        db.list<Workout>("workouts", { eq: { workout_date: date }, order: ["start_time", "asc"] }),
        db.list<Supplement>("supplements", { order: ["sort", "asc"] }),
        db.list<SupplementLog>("supplement_logs", { eq: { log_date: date } }),
      ]);
      setLogs(l);
      setWorkouts(w);
      setSupplements(s);
      setTaken(t);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [db, date]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  return { logs, workouts, supplements, taken, loading, error, reload: load };
}

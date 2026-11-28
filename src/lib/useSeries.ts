"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import type { WeighIn } from "./types";
import { weightTrend, type TrendPoint } from "./calc";

export function useWeighIns() {
  const { db } = useApp();
  const [weighIns, setWeighIns] = useState<WeighIn[]>([]);
  const [trend, setTrend] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    const w = await db.list<WeighIn>("weigh_ins", { order: ["weigh_date", "asc"] });
    setWeighIns(w);
    setTrend(weightTrend(w));
    setLoading(false);
  }, [db]);
  useEffect(() => {
    load();
  }, [load]);
  return { weighIns, trend, loading, reload: load };
}

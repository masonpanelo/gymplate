"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./ui";
import { addDays, prettyDate } from "@/lib/dates";

export function DateNav({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-surface px-1">
      <IconButton label="Previous day" onClick={() => onChange(addDays(date, -1))}>
        <ChevronLeft className="size-6" aria-hidden />
      </IconButton>
      <label className="relative cursor-pointer px-2 py-2 text-center font-heading text-xl font-bold uppercase">
        <span aria-live="polite">{prettyDate(date)}</span>
        <input type="date" value={date} onChange={(e) => e.target.value && onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" aria-label="Pick a date" />
      </label>
      <IconButton label="Next day" onClick={() => onChange(addDays(date, 1))}>
        <ChevronRight className="size-6" aria-hidden />
      </IconButton>
    </div>
  );
}

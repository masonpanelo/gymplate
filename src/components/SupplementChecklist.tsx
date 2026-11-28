"use client";

import { useState } from "react";
import { Check, Pill } from "lucide-react";
import { useApp } from "./AppProvider";
import { Card, cx } from "./ui";
import type { Supplement, SupplementLog } from "@/lib/types";
import { timeStr } from "@/lib/dates";

/** One-tap supplement checklist (advancement): tap to mark taken today, tap again to undo. */
export function SupplementChecklist({ date, supplements, taken, onChange }: { date: string; supplements: Supplement[]; taken: SupplementLog[]; onChange: () => void }) {
  const { db } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  if (!supplements.length) return null;

  async function toggle(s: Supplement) {
    setBusy(s.id);
    try {
      const existing = taken.find((t) => t.supplement_id === s.id);
      if (existing) await db.remove("supplement_logs", existing.id);
      else await db.insert<SupplementLog>("supplement_logs", { supplement_id: s.id, log_date: date, taken_at: new Date().toISOString() });
      onChange();
    } finally {
      setBusy(null);
    }
  }

  const done = supplements.filter((s) => taken.some((t) => t.supplement_id === s.id)).length;

  return (
    <Card>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-2xl font-bold uppercase">
          <Pill className="size-5 text-primary" aria-hidden /> Supplements
        </h2>
        <span className="tabular text-sm text-muted-foreground">
          {done}/{supplements.length} taken
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {supplements.map((s) => {
          const t = taken.find((x) => x.supplement_id === s.id);
          return (
            <li key={s.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={!!t}
                disabled={busy === s.id}
                onClick={() => toggle(s)}
                className={cx(
                  "flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-xl border px-3 text-left transition-colors duration-150",
                  t ? "border-accent/60 bg-accent/10" : "border-border bg-surface hover:bg-muted",
                )}
              >
                <span className={cx("flex size-6 items-center justify-center rounded-md border-2", t ? "border-accent bg-accent text-on-accent" : "border-muted-foreground")}>
                  {t ? <Check className="size-4" strokeWidth={3} aria-hidden /> : null}
                </span>
                <span className="flex-1 font-semibold">{s.name}</span>
                <span className="text-sm text-muted-foreground">{t ? `Taken ${timeStr(t.taken_at)}` : s.dose}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

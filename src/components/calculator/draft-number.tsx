"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { clamp } from "@/lib/utils";

/**
 * Keeps the characters being typed. A finished number below `min` becomes `min`,
 * and a finished number above `max` becomes `max`. An empty field is left unchanged.
 */
export function DraftNumber({
  value,
  min,
  max,
  step = 1,
  integer = false,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  integer?: boolean;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  const finish = (raw: string) => {
    setDraft(null);
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed === "-" || trimmed === ".") return;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) return;
    onCommit(clamp(integer ? Math.round(parsed) : parsed, min, max));
  };

  return (
    <Input
      type="number"
      inputMode={integer ? "numeric" : "decimal"}
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onFocus={(event) => setDraft(event.currentTarget.value)}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        if (next.trim() === "" || next === "-" || next.endsWith(".")) return;
        const parsed = Number(next);
        if (!Number.isFinite(parsed) || parsed < min || parsed > max) return;
        if (integer && !Number.isInteger(parsed)) return;
        onCommit(parsed);
      }}
      onBlur={(event) => finish(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

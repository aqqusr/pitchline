"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BORE_PROFILES, stockFor } from "@/lib/cad-math/standards";
import type { BoreId, FlangeMode, PitchStandardId } from "@/lib/cad-math/types";
import { cn } from "@/lib/utils";

const FLANGES: Array<{ id: FlangeMode; label: string }> = [
  { id: "none", label: "None" },
  { id: "single", label: "Single" },
  { id: "double", label: "Double" },
];

const fieldClass =
  "h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-xs text-primary outline-none focus:border-accent";

export function PulleyFields({
  title,
  swatch,
  standardId,
  teeth,
  boreId,
  flange,
  onTeeth,
  onBore,
  onFlange,
}: {
  title: string;
  swatch: string;
  standardId: PitchStandardId;
  teeth: number;
  boreId: BoreId;
  flange: FlangeMode;
  onTeeth: (teeth: number) => void;
  onBore: (bore: BoreId) => void;
  onFlange: (flange: FlangeMode) => void;
}) {
  const stock = stockFor(standardId);
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between border-b border-line pb-2">
        <h3 className="flex items-center gap-2 text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          <span className="inline-block size-2" style={{ background: swatch }} />
          {title}
        </h3>
        <span className="font-mono text-[12px] text-primary">{teeth}T</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {stock.map((pulley) => (
          <button
            key={pulley.teeth}
            type="button"
            title={pulley.sku ? `${pulley.source} ${pulley.sku}` : pulley.source}
            onClick={() => onTeeth(pulley.teeth)}
            className={cn(
              "h-6 rounded-[2px] border px-1.5 font-mono text-[11px]",
              teeth === pulley.teeth
                ? "border-accent bg-accent text-[#EAE4D9]"
                : "border-line text-muted-foreground hover:text-primary",
            )}
          >
            {pulley.teeth}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="space-y-1.5">
          <Label>Teeth</Label>
          <Input
            type="number"
            min={8}
            max={120}
            value={teeth}
            onChange={(event) => onTeeth(Number(event.target.value))}
          />
        </label>
        <label className="space-y-1.5">
          <Label>Bore</Label>
          <select
            value={boreId}
            onChange={(event) => onBore(event.target.value as BoreId)}
            className={fieldClass}
          >
            {BORE_PROFILES.map((bore) => (
              <option key={bore.id} value={bore.id}>
                {bore.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="space-y-1.5">
        <Label>Flange</Label>
        <div className="grid grid-cols-3 border border-line">
          {FLANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onFlange(item.id)}
              className={cn(
                "h-7 text-[10px] tracking-[0.12em] uppercase",
                flange === item.id
                  ? "bg-accent text-[#EAE4D9]"
                  : "text-muted-foreground hover:text-primary",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

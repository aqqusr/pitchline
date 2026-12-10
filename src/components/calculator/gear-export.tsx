"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { circlePoints } from "@/lib/cad-math/belt";
import { externalToothProfile, internalToothProfile } from "@/lib/cad-math/generators";
import { boreOutline } from "@/lib/cad-math/profile";
import type { BoreId, Vec2 } from "@/lib/cad-math/types";
import { downloadBuffer, downloadText } from "@/lib/exporters/download";
import { loopsDxf } from "@/lib/exporters/dxf";
import { cn } from "@/lib/utils";

export type GearFile = {
  part: "spur" | "internal" | "herringbone";
  name: string;
  module: number;
  teeth: number;
  face: number;
  bore?: number;
  helix?: number;
  pressure?: number;
  tip?: number;
  boreId?: BoreId;
  clearance?: number;
  outside?: number;
  hand?: "left" | "right";
};

export async function saveGearFile(format: "stl" | "step", gear: GearFile) {
  const response = await fetch("/api/cad", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format, name: gear.name, part: gear.part, gear }),
  });
  if (!response.ok) throw new Error((await response.text()) || "CAD export failed");
  const bytes = new Uint8Array(await response.arrayBuffer());
  const fallback = response.headers.get("X-Pitchline-Fallback") === "stl";
  const extension = format === "stl" || fallback ? "stl" : "step";
  downloadBuffer(bytes, `${gear.name}.${extension}`, extension === "step" ? "application/step" : "application/sla");
  return fallback ? "STEP write failed. Downloaded the STL instead." : null;
}

function holeLoop(gear: GearFile, root: number): Vec2[] | null {
  if (!gear.boreId) return null;
  const outline = boreOutline(gear.boreId, gear.clearance ?? 0.1, 48);
  const reach = outline.reduce((max, point) => Math.max(max, Math.hypot(point.x, point.y)), 0);
  return reach > 0.2 && reach < root - 0.4 ? outline : null;
}

export function downloadGearDxf(gear: GearFile) {
  const options = { pressureDeg: gear.pressure, tipRadiusMm: gear.tip };
  const loops: Vec2[][] = [];
  if (gear.part === "internal") {
    const outside = Math.max(gear.outside ?? 0, (gear.module * (gear.teeth + 6)) / 2);
    loops.push(circlePoints(outside, 96));
    loops.push(internalToothProfile(gear.module, gear.teeth, 8, options));
  } else {
    const transverse =
      gear.part === "herringbone" ? gear.module / Math.cos(((gear.helix ?? 15) * Math.PI) / 180) : gear.module;
    const root = Math.max(gear.module * 0.35, (transverse * gear.teeth) / 2 - 1.25 * gear.module);
    loops.push(externalToothProfile(transverse, gear.teeth, 8, options));
    const hole = holeLoop(gear, root);
    if (hole) loops.push(hole);
  }
  downloadText(loopsDxf(loops), `${gear.name}.dxf`);
}

export function GearExportBar({
  choices,
  choice,
  onChoice,
  busy,
  note,
  onSave,
  onDxf,
  onText,
}: {
  choices: Array<{ id: string; label: string }>;
  choice: string;
  onChoice: (id: string) => void;
  busy: boolean;
  note: string | null;
  onSave: (format: "stl" | "step") => void;
  onDxf: () => void;
  onText: () => void;
}) {
  return (
    <div className="space-y-2">
      {choices.length > 1 ? (
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}>
          {choices.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onChoice(item.id)}
              className={cn(
                "h-8 border text-[12px]",
                choice === item.id ? "border-accent bg-accent text-[#EAE4D9]" : "border-line text-muted-foreground hover:text-primary",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-1">
        <Button onClick={() => onSave("stl")} disabled={busy}>
          <Download className="size-3.5" /> STL
        </Button>
        <Button variant="secondary" onClick={() => onSave("step")} disabled={busy}>
          <Download className="size-3.5" /> STEP
        </Button>
        <Button variant="outline" onClick={onDxf} disabled={busy}>
          <Download className="size-3.5" /> DXF
        </Button>
        <Button variant="outline" onClick={onText} disabled={busy}>
          <Download className="size-3.5" /> Formulas
        </Button>
      </div>
      {note ? <p className="text-[12px] text-muted-foreground">{note}</p> : null}
    </div>
  );
}

export function useGearExport() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const save = async (format: "stl" | "step", gear: GearFile) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      setNote(await saveGearFile(format, gear));
    } catch (error) {
      setNote(error instanceof Error ? error.message : "CAD export failed");
    } finally {
      setBusy(false);
    }
  };
  return { busy, note, save, setNote };
}

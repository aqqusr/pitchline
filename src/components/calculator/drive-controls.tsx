"use client";

import { DraftNumber } from "@/components/calculator/draft-number";
import { PulleyFields } from "@/components/calculator/pulley-fields";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { beltsFor, BORE_PROFILES } from "@/lib/cad-math/standards";
import type {
  BoreId,
  CalculatorMode,
  FlangeMode,
  PitchStandard,
  PitchStandardId,
} from "@/lib/cad-math/types";
import { cn } from "@/lib/utils";

export function DriveControls({
  mode,
  onMode,
  standardId,
  onStandard,
  standard,
  z1,
  z2,
  onZ1,
  onZ2,
  bore1,
  bore2,
  onBore1,
  onBore2,
  flange1,
  flange2,
  onFlange1,
  onFlange2,
  beltLengthMm,
  onBeltLength,
  onBeltTeeth,
  targetCenterMm,
  onTarget,
  beltWidthMm,
  onBeltWidth,
  faceWidthMm,
  onFace,
  clearanceMm,
  onClearance,
  flangeThicknessMm,
  onFlangeThickness,
  flangeExtensionMm,
  onFlangeExtension,
}: {
  mode: CalculatorMode;
  onMode: (mode: CalculatorMode) => void;
  standardId: PitchStandardId;
  onStandard: (id: PitchStandardId) => void;
  standard: PitchStandard;
  z1: number;
  z2: number;
  onZ1: (teeth: number) => void;
  onZ2: (teeth: number) => void;
  bore1: BoreId;
  bore2: BoreId;
  onBore1: (bore: BoreId) => void;
  onBore2: (bore: BoreId) => void;
  flange1: FlangeMode;
  flange2: FlangeMode;
  onFlange1: (flange: FlangeMode) => void;
  onFlange2: (flange: FlangeMode) => void;
  beltLengthMm: number;
  onBeltLength: (lengthMm: number) => void;
  onBeltTeeth: (teeth: number) => void;
  targetCenterMm: number;
  onTarget: (center: number) => void;
  beltWidthMm: number;
  onBeltWidth: (width: number) => void;
  faceWidthMm: number;
  onFace: (width: number) => void;
  clearanceMm: number;
  onClearance: (clearance: number) => void;
  flangeThicknessMm: number;
  onFlangeThickness: (thickness: number) => void;
  flangeExtensionMm: number;
  onFlangeExtension: (extension: number) => void;
}) {
  const belts = beltsFor(standardId);
  const lengthTeeth = Math.round(beltLengthMm / standard.pitchMm);
  const beltKnown = belts.some((belt) => belt.teeth === lengthTeeth);
  const boreDetail = BORE_PROFILES.find((bore) => bore.id === bore1)?.detail;

  return (
    <div className="space-y-5">
      <p className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">Pitch configuration</p>
      <Tabs value={mode} onValueChange={(value) => onMode(value as CalculatorMode)}>
        <TabsList>
          <TabsTrigger value="from-center">Center distance</TabsTrigger>
          <TabsTrigger value="from-length">Belt length</TabsTrigger>
        </TabsList>
      </Tabs>

      <div>
        <Label>Pitch standard</Label>
        <div className="mt-1.5 grid grid-cols-3 border border-line">
          {(
            [
              ["gt2-2mm", "GT2 2 mm", "6 mm belt"],
              ["gt2-3mm", "GT2 3 mm", "REV ION / DUO"],
              ["htd-5m", "HTD 5M", "FRC / FTC"],
            ] as const
          ).map(([id, name, eco]) => (
            <button
              key={id}
              type="button"
              onClick={() => onStandard(id)}
              className={cn(
                "px-2.5 py-2 text-left",
                standardId === id ? "bg-accent text-[#EAE4D9]" : "text-muted-foreground hover:text-primary",
              )}
            >
              <div className="text-[12px] tracking-wide">{name}</div>
              <div className={cn("font-mono text-[10px] tracking-[0.08em]", standardId === id ? "text-[#EAE4D9]/75" : "text-muted-foreground")}>
                {eco}
              </div>
            </button>
          ))}
        </div>
      </div>

      <PulleyFields
        title="Pulley 1"
        swatch="#C8BBA8"
        standardId={standardId}
        teeth={z1}
        boreId={bore1}
        flange={flange1}
        onTeeth={onZ1}
        onBore={onBore1}
        onFlange={onFlange1}
      />
      <Separator />
      <PulleyFields
        title="Pulley 2"
        swatch="#7A1D2E"
        standardId={standardId}
        teeth={z2}
        boreId={bore2}
        flange={flange2}
        onTeeth={onZ2}
        onBore={onBore2}
        onFlange={onFlange2}
      />
      <p className="text-[11px] leading-relaxed text-muted-foreground">{boreDetail}</p>

      <Separator />

      {mode === "from-center" ? (
        <label className="block space-y-1">
          <Label>Center distance</Label>
          <DraftNumber
            min={10}
            max={800}
            step={0.1}
            value={targetCenterMm}
            onCommit={onTarget}
          />
          <Slider
            min={30}
            max={400}
            step={0.5}
            value={[targetCenterMm]}
            onValueChange={([value]) => onTarget(value)}
          />
          <p className="text-[11px] text-muted-foreground">
            Pulley teeth stay as entered. The belt length is the result.
          </p>
        </label>
      ) : (
        <div className="space-y-2">
          <label className="block space-y-1">
            <Label>Belt length</Label>
            <DraftNumber
              min={40}
              max={2500}
              step={standard.pitchMm}
              value={beltLengthMm}
              onCommit={onBeltLength}
            />
            <Slider
              min={Math.round(60 / standard.pitchMm) * standard.pitchMm}
              max={Math.round(1200 / standard.pitchMm) * standard.pitchMm}
              step={standard.pitchMm}
              value={[beltLengthMm]}
              onValueChange={([value]) => onBeltLength(value)}
            />
          </label>
          <label className="block space-y-1">
            <Label>Or stock belt</Label>
            <select
              value={beltKnown ? String(lengthTeeth) : "custom"}
              onChange={(event) => {
                if (event.target.value !== "custom") onBeltTeeth(Number(event.target.value));
              }}
              className="h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-xs text-primary outline-none focus:border-accent"
            >
              {belts.map((belt) => (
                <option key={belt.teeth} value={belt.teeth}>
                  {belt.teeth}T · {belt.lengthMm} mm · {belt.source}
                  {belt.sku ? ` · ${belt.sku}` : ""}
                </option>
              ))}
              {!beltKnown ? <option value="custom">Custom {lengthTeeth}T</option> : null}
            </select>
          </label>
          <p className="text-[11px] text-muted-foreground">
            Length snaps to a whole {standard.pitchMm} mm pitch. Center distance is the result.
          </p>
        </div>
      )}

      <label className="block space-y-1">
        <span className="flex items-baseline justify-between">
          <Label>Belt width</Label>
          <span className="font-mono text-[12px] text-primary">{beltWidthMm.toFixed(1)} mm</span>
        </span>
        <DraftNumber min={3} max={30} step={0.1} value={beltWidthMm} onCommit={onBeltWidth} />
        <Slider
          min={3}
          max={30}
          step={0.5}
          value={[Math.min(30, Math.max(3, beltWidthMm))]}
          onValueChange={([value]) => onBeltWidth(value)}
        />
        <p className="text-[11px] text-muted-foreground">
          Width of the belt loop. {standard.name} catalog belts are {standard.beltWidthMm} mm. Face width is the pulley.
        </p>
      </label>

      <label className="block space-y-2">
        <span className="flex items-baseline justify-between">
          <Label>Face width</Label>
          <span className="font-mono text-[12px] text-primary">{faceWidthMm.toFixed(1)} mm</span>
        </span>
        <Slider
          min={standardId === "gt2-2mm" ? 4 : standardId === "gt2-3mm" ? 6 : 9}
          max={standardId === "gt2-2mm" ? 12 : standardId === "gt2-3mm" ? 20 : 25}
          step={0.5}
          value={[faceWidthMm]}
          onValueChange={([value]) => onFace(value)}
        />
        <p className="text-[11px] text-muted-foreground">
          {standard.name} pulleys. Keep the face at least as wide as the belt.
        </p>
      </label>

      <label className="block space-y-2">
        <span className="flex items-baseline justify-between">
          <Label>FDM bore clearance</Label>
          <span className="font-mono text-[12px] text-primary">{clearanceMm.toFixed(2)} mm</span>
        </span>
        <Slider
          min={0}
          max={0.3}
          step={0.01}
          value={[clearanceMm]}
          onValueChange={([value]) => onClearance(value)}
        />
        <p className="text-[11px] text-muted-foreground">
          Use 0 mm for a CNC bore or a broached hex. 0.10 mm radial is a typical FDM starting point.
        </p>
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1">
          <Label>Flange thickness</Label>
          <Input
            type="number"
            min={0.8}
            max={4}
            step={0.1}
            value={flangeThicknessMm}
            onChange={(event) => onFlangeThickness(Number(event.target.value))}
          />
        </label>
        <label className="space-y-1">
          <Label>Flange lip</Label>
          <Input
            type="number"
            min={0.5}
            max={8}
            step={0.1}
            value={flangeExtensionMm}
            onChange={(event) => onFlangeExtension(Number(event.target.value))}
          />
        </label>
      </div>
    </div>
  );
}

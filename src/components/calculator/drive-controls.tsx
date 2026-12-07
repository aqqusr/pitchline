"use client";

import { PulleyFields } from "@/components/calculator/pulley-fields";
import { LengthControl, useDevice } from "@/components/device-memory";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { beltsFor } from "@/lib/cad-math/standards";
import { formatLength } from "@/lib/units";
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
  const { unit } = useDevice();
  const belts = beltsFor(standardId);
  const lengthTeeth = Math.round(beltLengthMm / standard.pitchMm);
  const beltKnown = belts.some((belt) => belt.teeth === lengthTeeth);
  const faceMin = standardId === "gt2-2mm" ? 4 : standardId === "gt2-3mm" ? 6 : 9;
  const faceMax = standardId === "gt2-2mm" ? 12 : standardId === "gt2-3mm" ? 20 : 25;

  return (
    <div className="space-y-5">
      <Tabs value={mode} onValueChange={(value) => onMode(value as CalculatorMode)}>
        <TabsList>
          <TabsTrigger value="from-center">Find belt</TabsTrigger>
          <TabsTrigger value="from-length">Find center</TabsTrigger>
        </TabsList>
      </Tabs>

      <div>
        <Label>Pitch</Label>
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
              <div className="text-[13px]">{name}</div>
              <div className={cn("text-[11px]", standardId === id ? "text-[#EAE4D9]/80" : "text-muted-foreground")}>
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
      <Separator />

      {mode === "from-center" ? (
        <LengthControl
          label="Center distance"
          mm={targetCenterMm}
          minMm={10}
          maxMm={800}
          stepMm={0.1}
          sliderMinMm={30}
          sliderMaxMm={400}
          sliderStepMm={0.5}
          onMm={onTarget}
        />
      ) : (
        <div className="space-y-2">
          <LengthControl
            label="Belt length"
            mm={beltLengthMm}
            minMm={40}
            maxMm={2500}
            stepMm={standard.pitchMm}
            sliderMinMm={Math.round(60 / standard.pitchMm) * standard.pitchMm}
            sliderMaxMm={Math.round(1200 / standard.pitchMm) * standard.pitchMm}
            sliderStepMm={standard.pitchMm}
            onMm={onBeltLength}
          />
          <label className="block space-y-1">
            <Label>Stock belt</Label>
            <select
              value={beltKnown ? String(lengthTeeth) : "custom"}
              onChange={(event) => {
                if (event.target.value !== "custom") onBeltTeeth(Number(event.target.value));
              }}
              className="h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-xs text-primary outline-none focus:border-accent"
            >
              {belts.map((belt) => (
                <option key={belt.teeth} value={belt.teeth}>
                  {belt.teeth}T · {formatLength(belt.lengthMm, unit)} {unit} · {belt.source}
                  {belt.sku ? ` · ${belt.sku}` : ""}
                </option>
              ))}
              {!beltKnown ? <option value="custom">Custom {lengthTeeth}T</option> : null}
            </select>
          </label>
        </div>
      )}

      <LengthControl
        label="Belt width"
        mm={beltWidthMm}
        minMm={3}
        maxMm={30}
        stepMm={0.1}
        sliderStepMm={0.5}
        onMm={onBeltWidth}
      />

      <details className="space-y-3">
        <summary className="cursor-pointer text-[13px] text-primary">Pulley fit</summary>
        <LengthControl
          label="Face width"
          mm={faceWidthMm}
          minMm={faceMin}
          maxMm={faceMax}
          stepMm={0.5}
          onMm={onFace}
        />
        <LengthControl
          label="Bore clearance"
          mm={clearanceMm}
          minMm={0}
          maxMm={0.3}
          stepMm={0.01}
          onMm={onClearance}
        />
        <div className="grid grid-cols-2 gap-2">
          <LengthControl
            label="Flange thickness"
            mm={flangeThicknessMm}
            minMm={0.8}
            maxMm={4}
            stepMm={0.1}
            onMm={onFlangeThickness}
          />
          <LengthControl
            label="Flange lip"
            mm={flangeExtensionMm}
            minMm={0.5}
            maxMm={8}
            stepMm={0.1}
            onMm={onFlangeExtension}
          />
        </div>
      </details>
    </div>
  );
}

"use client";

import { AlertTriangle, Copy, Download } from "lucide-react";
import { Formula } from "@/components/calculator/formula-block";
import { SwapText } from "@/components/motion/swap-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { LengthControl, useLength } from "@/components/device-memory";
import type { GeneratedBelt } from "@/lib/cad-math/belt";
import type { CalculatorMode, DriveAnalysis, PitchStandard } from "@/lib/cad-math/types";
import { formatLength } from "@/lib/units";
import { cn } from "@/lib/utils";

export function SpeedReadout({
  ratioLabel,
  ratio,
  rpm,
  onRpm,
}: {
  ratioLabel: string;
  ratio: number;
  rpm: string;
  onRpm: (value: string) => void;
}) {
  const input = Number(rpm);
  const ready = rpm.trim() !== "" && Number.isFinite(input) && input >= 0 && Number.isFinite(ratio) && ratio !== 0;
  const output = ready ? input / ratio : null;
  return (
    <div className="space-y-2.5 border border-line p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">Gear ratio</span>
        <span className="text-right">
          <span className="block font-mono text-[1.65rem] leading-none text-primary">{ratioLabel}</span>
          {ratioLabel.includes(":") ? (
            <span className="mt-1 block font-mono text-[12px] text-muted-foreground">{Math.abs(ratio).toFixed(3)}</span>
          ) : null}
        </span>
      </div>
      <label className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted-foreground">Input rpm</span>
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step={1}
          value={rpm}
          placeholder="0"
          onChange={(event) => onRpm(event.target.value)}
          className="h-8 w-24 text-right"
        />
      </label>
      <div className="flex items-baseline justify-between gap-3 border-t border-line pt-2">
        <span className="text-[13px] text-muted-foreground">Output rpm</span>
        <span className="font-mono text-[1.65rem] leading-none text-primary">
          <SwapText value={output == null ? "—" : output.toFixed(1)} />
        </span>
      </div>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="border-b border-line py-2">
      <div className="text-[12px] text-muted-foreground">{label}</div>
      <div className="font-mono text-[13px] text-primary">
        {value}
        {unit ? <span className="ml-1 text-[10px] tracking-normal text-muted-foreground">{unit}</span> : null}
      </div>
    </div>
  );
}

export function ResultsPanel({
  drive,
  mode,
  generated,
  targetCenterMm,
  holeDiameterMm,
  onHoleDiameter,
  onExportStl,
  onExportStep,
  onExportProfile,
  onExportPlate,
  exportTarget,
  onExportTarget,
  onExportBeltStl,
  onExportBeltStep,
  rpm,
  onRpm,
  ratio,
}: {
  drive: DriveAnalysis;
  standard: PitchStandard;
  mode: CalculatorMode;
  generated: GeneratedBelt;
  targetCenterMm: number;
  pulleyLabel: string;
  holeDiameterMm: number;
  onHoleDiameter: (value: number) => void;
  onExportStl: () => void;
  onExportStep: () => void;
  onExportProfile: () => void;
  onExportPlate: () => void;
  exportTarget: 1 | 2;
  onExportTarget: (pulley: 1 | 2) => void;
  beltWidthMm: number;
  onExportBeltStl: () => void;
  onExportBeltStep: () => void;
  rpm: string;
  onRpm: (value: string) => void;
  ratio: number;
}) {
  const solvingBelt = mode === "from-center";
  const headline = solvingBelt ? drive.beltLengthMm : drive.centerMm;
  const { unit, len } = useLength();
  const copyHeadline = () => {
    if (Number.isFinite(headline)) void navigator.clipboard.writeText(`${formatLength(headline, unit)} ${unit}`);
  };
  return (
    <div className="space-y-5">
      <div>
        <div className="text-[13px] text-muted-foreground">
          {solvingBelt ? "Belt length" : "Center distance"}
        </div>
        <div className="mt-1 flex items-end justify-between gap-2 border-b border-line pb-3">
          <div className="font-mono text-[2rem] leading-none tracking-tight text-primary">
            <SwapText value={Number.isFinite(headline) ? len(headline) : "—"} />
            <span className="ml-1.5 text-sm text-muted-foreground">{unit}</span>
          </div>
          <Button
            variant="outline"
            size="icon"
            onClick={copyHeadline}
            aria-label={solvingBelt ? "Copy belt length" : "Copy center distance"}
          >
            <Copy className="size-3.5" />
          </Button>
        </div>
        <p className="mt-2 font-mono text-[12px] text-primary">
          {drive.beltTeeth}T · {len(solvingBelt ? drive.centerMm : drive.beltLengthMm)} {unit}{" "}
          {solvingBelt ? "center" : "pitch length"}
        </p>
        {solvingBelt && Number.isFinite(generated.idealLengthMm) ? (
          <p className="mt-1 font-mono text-[12px] text-muted-foreground">
            {len(generated.idealLengthMm)} {unit} at {len(targetCenterMm)} {unit} → {generated.teeth}T
          </p>
        ) : null}
      </div>

      <SpeedReadout ratioLabel={drive.ratioLabel} ratio={ratio} rpm={rpm} onRpm={onRpm} />

      <div className="grid grid-cols-2 gap-x-5">
        <Stat label="Pitch 1" value={len(drive.pulley1.pitchDiameterMm)} unit={unit} />
        <Stat label="Pitch 2" value={len(drive.pulley2.pitchDiameterMm)} unit={unit} />
        <Stat label="Outside 1" value={len(drive.pulley1.outsideDiameterMm)} unit={unit} />
        <Stat label="Outside 2" value={len(drive.pulley2.outsideDiameterMm)} unit={unit} />
      </div>

      {drive.warnings.map((warning) => (
        <div
          key={warning.message}
          className="flex gap-2 border-l-2 border-accent px-2 py-1 text-xs text-primary"
        >
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>{warning.message}</span>
        </div>
      ))}

      <Separator />

      <details className="group">
        <summary className="cursor-pointer text-[13px] text-primary">Formulas</summary>
        <div className="mt-2 space-y-2">
          <Formula display tex={String.raw`D=\frac{Zp}{\pi}\qquad D_o=D-2U`} />
          <Formula
            display
            tex={String.raw`L=2C\cos\alpha+R_1(\pi-2\alpha)+R_2(\pi+2\alpha)`}
          />
          <Formula display tex={String.raw`i=\frac{z_2}{z_1}\qquad n_2=n_1/i`} />
        </div>
      </details>

      <Separator />

      <div className="space-y-2">
        <div className="text-[13px] text-primary">Download</div>
        <div className="grid grid-cols-2 gap-1">
          <Button
            variant={exportTarget === 1 ? "secondary" : "outline"}
            size="sm"
            onClick={() => onExportTarget(1)}
          >
            Pulley 1
          </Button>
          <Button
            variant={exportTarget === 2 ? "secondary" : "outline"}
            size="sm"
            onClick={() => onExportTarget(2)}
          >
            Pulley 2
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <Button onClick={onExportStl}>
            <Download className="size-3.5" /> STL
          </Button>
          <Button variant="secondary" onClick={onExportStep}>
            <Download className="size-3.5" /> STEP
          </Button>
          <Button variant="outline" onClick={onExportProfile}>
            Profile DXF
          </Button>
          <Button variant="outline" onClick={onExportPlate} disabled={!drive.valid}>
            Plate DXF
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-1">
          <Button variant="outline" onClick={onExportBeltStl} disabled={!drive.valid}>
            <Download className="size-3.5" /> Belt STL
          </Button>
          <Button variant="outline" onClick={onExportBeltStep} disabled={!drive.valid}>
            <Download className="size-3.5" /> Belt STEP
          </Button>
        </div>
        <LengthControl
          label="Plate hole"
          mm={holeDiameterMm}
          minMm={2}
          maxMm={80}
          stepMm={0.025}
          onMm={onHoleDiameter}
        />
        <div className="flex gap-1">
          {[11, 8, 22.225, 28.575].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onHoleDiameter(value)}
              className={cn(
                "h-7 flex-1 border font-mono text-[10px]",
                Math.abs(holeDiameterMm - value) < 0.001
                  ? "border-accent bg-accent text-[#EAE4D9]"
                  : "border-line text-muted-foreground hover:text-primary",
              )}
            >
              {formatLength(value, unit)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

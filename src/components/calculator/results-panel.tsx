"use client";

import { AlertTriangle, Copy, Download, FileBox, Ruler } from "lucide-react";
import { Formula } from "@/components/calculator/formula-block";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { GeneratedBelt } from "@/lib/cad-math/belt";
import type { BeltMatch, CalculatorMode, DriveAnalysis, PitchStandard } from "@/lib/cad-math/types";
import { cn, formatMm, formatSignedMm } from "@/lib/utils";

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="border-b border-line py-2">
      <div className="text-[10px] tracking-[0.16em] text-muted-foreground uppercase">{label}</div>
      <div className="font-mono text-[13px] text-primary">
        {value}
        {unit ? <span className="ml-1 text-[10px] tracking-normal text-muted-foreground">{unit}</span> : null}
      </div>
    </div>
  );
}

export function ResultsPanel({
  drive,
  standard,
  mode,
  generated,
  targetCenterMm,
  matches,
  selectedTeeth,
  onSelectMatch,
  pulleyLabel,
  holeDiameterMm,
  onHoleDiameter,
  onExportStl,
  onExportStep,
  onExportProfile,
  onExportPlate,
  exportTarget,
  onExportTarget,
  beltWidthMm,
  onExportBeltStl,
  onExportBeltStep,
}: {
  drive: DriveAnalysis;
  standard: PitchStandard;
  mode: CalculatorMode;
  generated: GeneratedBelt;
  targetCenterMm: number;
  matches: BeltMatch[];
  selectedTeeth: number | null;
  onSelectMatch: (teeth: number) => void;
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
}) {
  const selected = matches.find((match) => match.teeth === selectedTeeth) ?? matches[0];
  const solvingBelt = mode === "from-center";
  const headline = solvingBelt ? drive.beltLengthMm : drive.centerMm;
  const copyHeadline = () => {
    if (Number.isFinite(headline)) void navigator.clipboard.writeText(headline.toFixed(3));
  };
  const alpha = (Math.abs(drive.alphaRad) * 180) / Math.PI;
  const quadDelta = Math.abs(drive.centerMm - drive.quadraticCenterMm);

  return (
    <div className="space-y-5">
      <div>
        <div className="text-[10px] tracking-[0.22em] text-muted-foreground uppercase">
          {solvingBelt ? "Belt length" : "Center distance"}
        </div>
        <div className="mt-1 flex items-end justify-between gap-2 border-b border-line pb-3">
          <div className="font-mono text-[2rem] leading-none tracking-tight text-primary">
            {Number.isFinite(headline) ? formatMm(headline) : "—"}
            <span className="ml-1.5 text-sm text-muted-foreground">mm</span>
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
          {drive.beltTeeth}T · {formatMm(solvingBelt ? drive.centerMm : drive.beltLengthMm)} mm{" "}
          {solvingBelt ? "center" : "pitch length"}
        </p>
        {solvingBelt && Number.isFinite(generated.idealLengthMm) ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            Exact pitch length at {formatMm(targetCenterMm, 2)} mm is {formatMm(generated.idealLengthMm)} mm.
            Nearest loop is {generated.teeth}T.
          </p>
        ) : null}
        <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
          <span className="font-mono text-primary">{drive.ratioLabel}</span> tooth ratio · pulley 2 at{" "}
          <span className="font-mono text-primary">{drive.speedRatio.toFixed(3)}×</span> pulley 1
          {drive.torqueRatio >= 1
            ? ` · ${drive.torqueRatio.toFixed(3)}:1 reduction`
            : ` · 1:${(1 / drive.torqueRatio).toFixed(3)} overdrive`}
        </p>
        {drive.valid && quadDelta > 0.02 ? (
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">
            Quadratic estimate {formatMm(drive.quadraticCenterMm)} mm · exact Newton {formatMm(drive.centerMm)} mm
          </p>
        ) : null}
      </div>

      {mode === "from-center" && selected ? (
        <div className="border-l-2 border-accent px-2.5 py-1.5 text-xs text-primary">
          <span className="font-mono">{selected.teeth}T</span> at{" "}
          <span className="font-mono">{formatMm(targetCenterMm, 2)} mm</span> is{" "}
          <span className="font-mono">{formatSignedMm(selected.deltaMm)}</span>{" "}
          {selected.condition === "tension"
            ? "tight, belt short"
            : selected.condition === "slack"
              ? "slack, belt long"
              : "within 0.15 mm"}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-x-5">
        <Stat label="PD 1" value={formatMm(drive.pulley1.pitchDiameterMm)} unit="mm" />
        <Stat label="PD 2" value={formatMm(drive.pulley2.pitchDiameterMm)} unit="mm" />
        <Stat label="OD 1" value={formatMm(drive.pulley1.outsideDiameterMm)} unit="mm" />
        <Stat label="OD 2" value={formatMm(drive.pulley2.outsideDiameterMm)} unit="mm" />
        <Stat label="Wrap 1" value={((drive.wrap1Rad * 180) / Math.PI).toFixed(1)} unit="deg" />
        <Stat label="Wrap 2" value={((drive.wrap2Rad * 180) / Math.PI).toFixed(1)} unit="deg" />
        <Stat label="Mesh 1" value={drive.teethInMesh1.toFixed(1)} unit="teeth" />
        <Stat label="Mesh 2" value={drive.teethInMesh2.toFixed(1)} unit="teeth" />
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

      {mode === "from-center" ? (
        <div className="space-y-1.5">
          <div className="text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
            Nearest belts
          </div>
          {matches.length === 0 ? (
            <p className="text-xs text-danger">Target center is inside the pitch circles.</p>
          ) : (
            matches.map((match) => (
              <button
                key={match.teeth}
                type="button"
                onClick={() => onSelectMatch(match.teeth)}
                className={cn(
                  "flex w-full items-center justify-between border-b border-line px-1 py-2 text-left",
                  match.teeth === selected?.teeth ? "border-l-2 border-l-accent pl-2" : "hover:text-primary",
                )}
              >
                <span>
                  <span className="font-mono text-sm">{match.teeth}T</span>
                  <span className="ml-2 text-[11px] text-muted-foreground">
                    {match.lengthMm.toFixed(0)} mm
                    {match.catalog ? ` · ${match.source}` : " · custom"}
                  </span>
                </span>
                <span
                  className={cn(
                    "font-mono text-[11px]",
                    match.condition === "tension" ? "text-accent" : "text-primary",
                  )}
                >
                  {formatSignedMm(match.deltaMm)}
                </span>
              </button>
            ))
          )}
        </div>
      ) : null}

      <Separator />

      <details open className="group">
        <summary className="cursor-pointer text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          Pitch-line formulas
        </summary>
        <div className="mt-2 space-y-2 text-xs text-muted-foreground">
          <p>
            U = {standard.pldMm.toFixed(4)} mm for {standard.name}. The cord rides on the pitch
            diameter; the belt tooth root sits on the outside diameter.
          </p>
          <Formula display tex={String.raw`D=\frac{Zp}{\pi}\qquad D_o=D-2U`} />
          <Formula display tex={String.raw`\sin\alpha=\frac{R_2-R_1}{C}`} />
          <Formula
            display
            tex={String.raw`L=2C\cos\alpha+R_1(\pi-2\alpha)+R_2(\pi+2\alpha)`}
          />
          <p>
            <span className="font-mono text-primary">α = {drive.valid ? alpha.toFixed(2) : "—"}°</span>
            . The inverse is transcendental, so C is Newton-refined from the quadratic estimate.
            ∂L/∂C = 2 cos α.
          </p>
          <Formula
            display
            tex={String.raw`2C^2+\left(\frac{\pi}{2}(D_1+D_2)-L\right)C+\frac{(D_2-D_1)^2}{4}=0`}
          />
          <p>
            REV&apos;s shortcut C = (T − Z) × 1.5 mm is exact only when both GT2 pulleys have the
            same tooth count. Unequal pulleys need the formula above.
          </p>
        </div>
      </details>

      <Separator />

      <div className="space-y-2">
        <div className="flex items-center gap-2 text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
          <FileBox className="size-3.5" />
          Export {pulleyLabel}
        </div>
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
            <Ruler className="size-3.5" /> Plate DXF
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
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          The belt solid is the closed loop at the solved center: {drive.beltTeeth} teeth ×{" "}
          {standard.pitchMm} mm, tooth profile inside, {beltWidthMm.toFixed(1)} mm wide along Z.
        </p>
        <label className="block space-y-1">
          <span className="text-[10px] tracking-wide text-muted-foreground uppercase">
            Plate hole diameter
          </span>
          <div className="flex gap-1">
            {[
              ["11", 11],
              ["8", 8],
              ["22.225", 22.225],
              ["28.575", 28.575],
            ].map(([label, value]) => (
              <button
                key={label}
                type="button"
                onClick={() => onHoleDiameter(Number(value))}
                className={cn(
                  "h-7 flex-1 border font-mono text-[10px]",
                  Math.abs(holeDiameterMm - Number(value)) < 0.001
                    ? "border-accent bg-accent text-[#EAE4D9]"
                    : "border-line text-muted-foreground hover:text-primary",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={2}
            max={80}
            step={0.025}
            value={holeDiameterMm}
            onChange={(event) => onHoleDiameter(Number(event.target.value))}
            className="h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-sm text-primary outline-none focus:border-accent"
          />
        </label>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          STEP is an OpenCASCADE AP214 solid in millimetres, shaft on Z. STL is the binary mesh of
          that solid. A failed solid is reported on the canvas and is not saved. The profile DXF is
          the 2D outline. Plate DXF holes are{" "}
          {formatMm(drive.centerMm)} mm apart. Cut the CUT layer; SCRIBE and NOTES are layout only.
        </p>
        <div className="flex flex-wrap gap-1">
          <Badge>mm</Badge>
          <Badge>Z axis = shaft</Badge>
        </div>
      </div>
    </div>
  );
}

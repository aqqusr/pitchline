"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Box, CircleDot, RotateCcw } from "lucide-react";
import { DriveControls } from "@/components/calculator/drive-controls";
import { ResultsPanel } from "@/components/calculator/results-panel";
import { Button } from "@/components/ui/button";
import { analyzeDrive, generateBeltFromCenter, generateBeltFromLength, matchBelts } from "@/lib/cad-math/belt";
import { buildPulleyMesh } from "@/lib/cad-math/mesh";
import { beltsFor, PLATE_HOLES, standardById } from "@/lib/cad-math/standards";
import type {
  BoreId,
  CalculatorMode,
  FlangeMode,
  PitchStandardId,
  PulleyConfig,
} from "@/lib/cad-math/types";
import { downloadBuffer } from "@/lib/exporters/download";
import { plateDxf, profileDxf } from "@/lib/exporters/dxf";
import { clamp, formatMm } from "@/lib/utils";

const PulleyViewport = dynamic(
  () => import("@/components/canvas/pulley-scene").then((mod) => mod.PulleyViewport),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">
        Starting viewport…
      </div>
    ),
  },
);

function integer(value: number, min: number, max: number, fallback: number) {
  if (!Number.isFinite(value)) return fallback;
  return clamp(Math.round(value), min, max);
}

export function CalculatorApp() {
  const [mode, setMode] = useState<CalculatorMode>("from-center");
  const [standardId, setStandardId] = useState<PitchStandardId>("gt2-3mm");
  const [z1, setZ1] = useState(24);
  const [z2, setZ2] = useState(48);
  const [beltLengthMm, setBeltLengthMm] = useState(630);
  const [targetCenterMm, setTargetCenterMm] = useState(150);
  const [bore1, setBore1] = useState<BoreId>("rev-hex-5");
  const [bore2, setBore2] = useState<BoreId>("rev-hex-5");
  const [flange1, setFlange1] = useState<FlangeMode>("none");
  const [flange2, setFlange2] = useState<FlangeMode>("single");
  const [faceWidthMm, setFaceWidthMm] = useState(9);
  const [beltWidthMm, setBeltWidthMm] = useState(9);
  const [clearanceMm, setClearanceMm] = useState(0.1);
  const [flangeThicknessMm, setFlangeThicknessMm] = useState(1.5);
  const [flangeExtensionMm, setFlangeExtensionMm] = useState(2.381);
  const [exportTarget, setExportTarget] = useState<1 | 2>(1);
  const [holeDiameterMm, setHoleDiameterMm] = useState(11);
  const [wireframe, setWireframe] = useState(false);
  const [showPitch, setShowPitch] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const standard = standardById(standardId);
  const safeZ1 = integer(z1, 8, 120, 24);
  const safeZ2 = integer(z2, 8, 120, 48);
  const safeLength = clamp(Number.isFinite(beltLengthMm) ? beltLengthMm : 630, 40, 2500);
  const safeTarget = clamp(Number.isFinite(targetCenterMm) ? targetCenterMm : 150, 10, 800);
  const safeFace = clamp(faceWidthMm, 4, 30);
  const safeBelt = clamp(beltWidthMm, 3, 30);
  const safeClearance = clamp(clearanceMm, 0, 0.4);
  const safeFlangeT = clamp(flangeThicknessMm, 0.6, 5);
  const safeFlangeE = clamp(flangeExtensionMm, 0.4, 8);

  const generated = useMemo(
    () =>
      mode === "from-center"
        ? generateBeltFromCenter(standard, safeZ1, safeZ2, safeTarget)
        : generateBeltFromLength(standard, safeZ1, safeZ2, safeLength),
    [mode, standard, safeZ1, safeZ2, safeTarget, safeLength],
  );
  const matches = useMemo(
    () => matchBelts(safeTarget, standard, safeZ1, safeZ2, beltsFor(standardId)),
    [safeTarget, standard, safeZ1, safeZ2, standardId],
  );
  const activeBelt =
    mode === "from-center" && matches.some((match) => match.teeth === selectedMatch)
      ? (selectedMatch as number)
      : generated.teeth;

  const drive = useMemo(
    () =>
      analyzeDrive(
        standard,
        safeZ1,
        safeZ2,
        activeBelt,
        bore1,
        bore2,
        safeClearance,
        safeFace,
        safeBelt,
      ),
    [standard, safeZ1, safeZ2, activeBelt, bore1, bore2, safeClearance, safeFace, safeBelt],
  );

  const pulley1 = useMemo<PulleyConfig>(
    () => ({
      teeth: safeZ1,
      boreId: bore1,
      clearanceMm: safeClearance,
      flange: flange1,
      flangeThicknessMm: safeFlangeT,
      flangeExtensionMm: safeFlangeE,
      faceWidthMm: safeFace,
    }),
    [safeZ1, bore1, safeClearance, flange1, safeFlangeT, safeFlangeE, safeFace],
  );
  const pulley2 = useMemo<PulleyConfig>(
    () => ({
      teeth: safeZ2,
      boreId: bore2,
      clearanceMm: safeClearance,
      flange: flange2,
      flangeThicknessMm: safeFlangeT,
      flangeExtensionMm: safeFlangeE,
      faceWidthMm: safeFace,
    }),
    [safeZ2, bore2, safeClearance, flange2, safeFlangeT, safeFlangeE, safeFace],
  );

  const chooseStandard = (id: PitchStandardId) => {
    const next = standardById(id);
    const belts = beltsFor(id);
    setStandardId(id);
    setFaceWidthMm(next.defaultFaceWidthMm);
    setBeltWidthMm(next.beltWidthMm);
    setFlangeExtensionMm(next.flangeExtensionMm);
    setBore1(id === "gt2-3mm" ? "rev-hex-5" : id === "gt2-2mm" ? "round-5" : "hex-half");
    setBore2(id === "gt2-3mm" ? "rev-hex-5" : id === "gt2-2mm" ? "round-5" : "hex-half");
    setHoleDiameterMm(id === "htd-5m" ? 28.575 : 11);
    const fallbackTeeth = id === "gt2-3mm" ? 210 : id === "gt2-2mm" ? 100 : 120;
    const teeth = belts.some((belt) => belt.teeth === generated.teeth) ? generated.teeth : fallbackTeeth;
    setBeltLengthMm(teeth * next.pitchMm);
    setSelectedMatch(null);
  };

  const partName = (which: 1 | 2) => {
    const teeth = which === 1 ? safeZ1 : safeZ2;
    const bore = which === 1 ? bore1 : bore2;
    return `pitchline-${standardId}-${teeth}t-${bore}`;
  };

  const exportMesh = (which: 1 | 2) =>
    buildPulleyMesh(which === 1 ? pulley1 : pulley2, standard, "export");

  const postCad = async (name: string, format: "step" | "stl", payload: Record<string, unknown>) => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    try {
      const response = await fetch("/api/cad", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, name, standardId, ...payload }),
      });
      if (!response.ok) {
        throw new Error((await response.text()) || "CAD export failed");
      }
      const bytes = new Uint8Array(await response.arrayBuffer());
      const fallback = response.headers.get("X-Pitchline-Fallback") === "stl";
      const extension = format === "stl" || fallback ? "stl" : "step";
      const mime = extension === "step" ? "application/step" : "application/sla";
      const volume = response.headers.get("X-Pitchline-Volume");
      const solids = response.headers.get("X-Pitchline-Solids");
      console.log(
        `[pitchline] received ${extension} ${bytes.byteLength} bytes, ${solids} solid, ${volume} mm^3`,
      );
      downloadBuffer(bytes, `${name}.${extension}`, mime);
      if (fallback) setExportError("STEP write failed. Downloaded the STL instead.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "CAD export failed";
      console.error("[pitchline]", message);
      setExportError(message);
    } finally {
      setExporting(false);
    }
  };

  const saveCad = (which: 1 | 2, format: "step" | "stl") => {
    const name = partName(which);
    void postCad(name, format, { config: which === 1 ? pulley1 : pulley2 });
  };

  const saveBelt = (format: "step" | "stl") => {
    if (!drive.valid) return;
    const name = `pitchline-${standardId}-belt-${drive.beltTeeth}t`;
    void postCad(name, format, {
      part: "belt",
      belt: {
        z1: safeZ1,
        z2: safeZ2,
        teeth: drive.beltTeeth,
        widthMm: safeBelt,
      },
    });
  };

  return (
    <div className="relative z-10 flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-2.5">
        <div className="flex items-baseline gap-4">
          <div className="font-mono text-[11px] tracking-[0.28em] text-primary">PITCHLINE</div>
          <div className="hidden text-[10px] tracking-[0.16em] text-muted-foreground uppercase sm:block">
            GT2 2 mm · GT2 3 mm · HTD 5M
          </div>
        </div>
        <div className="hidden items-center gap-3 font-mono text-[10px] tracking-[0.16em] text-muted-foreground uppercase md:flex">
          <span>REV ION</span>
          <span className="h-3 w-px bg-line" />
          <span>REV DUO</span>
          <span className="h-3 w-px bg-line" />
          <span>FRC HTD</span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_minmax(0,1fr)_332px]">
        <aside className="min-h-0 overflow-y-auto border-line bg-surface px-4 py-4 lg:border-r">
          <DriveControls
            mode={mode}
            onMode={setMode}
            standardId={standardId}
            onStandard={chooseStandard}
            standard={standard}
            z1={safeZ1}
            z2={safeZ2}
            onZ1={(value) => {
              const next = Math.round(value);
              setZ1(next);
              if (next !== z1) setSelectedMatch(null);
            }}
            onZ2={(value) => {
              const next = Math.round(value);
              setZ2(next);
              if (next !== z2) setSelectedMatch(null);
            }}
            bore1={bore1}
            bore2={bore2}
            onBore1={setBore1}
            onBore2={setBore2}
            flange1={flange1}
            flange2={flange2}
            onFlange1={setFlange1}
            onFlange2={setFlange2}
            beltLengthMm={safeLength}
            onBeltLength={setBeltLengthMm}
            onBeltTeeth={(teeth) => {
              setBeltLengthMm(teeth * standard.pitchMm);
              setSelectedMatch(null);
            }}
            targetCenterMm={safeTarget}
            onTarget={(value) => {
              setTargetCenterMm(clamp(value, 10, 800));
              setSelectedMatch(null);
            }}
            beltWidthMm={safeBelt}
            onBeltWidth={setBeltWidthMm}
            faceWidthMm={safeFace}
            onFace={setFaceWidthMm}
            clearanceMm={safeClearance}
            onClearance={setClearanceMm}
            flangeThicknessMm={safeFlangeT}
            onFlangeThickness={setFlangeThicknessMm}
            flangeExtensionMm={safeFlangeE}
            onFlangeExtension={setFlangeExtensionMm}
          />
        </aside>

        <main className="relative min-h-[440px] bg-canvas lg:min-h-0">
          <PulleyViewport
            standard={standard}
            pulley1={pulley1}
            pulley2={pulley2}
            geometry1={drive.pulley1}
            geometry2={drive.pulley2}
            centerMm={drive.valid ? drive.centerMm : 0}
            valid={drive.valid}
            wireframe={wireframe}
            showPitch={showPitch}
            resetNonce={resetNonce}
            beltTeeth={drive.beltTeeth}
            beltWidthMm={safeBelt}
          />
          <div className="pointer-events-none absolute top-4 left-4">
            <div className="font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
              {standard.name} · {activeBelt}T · {drive.beltLengthMm.toFixed(0)} mm · {safeBelt.toFixed(1)} mm wide
            </div>
            <div className="mt-1 font-mono text-sm text-primary">
              {drive.valid ? `${formatMm(drive.centerMm)} mm` : "No wrap"}
              <span className="ml-3 text-muted-foreground">{drive.ratioLabel}</span>
            </div>
          </div>
          <div className="absolute top-4 right-4 flex gap-1">
            <Button
              variant={wireframe ? "secondary" : "outline"}
              size="sm"
              onClick={() => setWireframe((value) => !value)}
            >
              <Box className="size-3.5" />
              {wireframe ? "Solid" : "Wire"}
            </Button>
            <Button
              variant={showPitch ? "secondary" : "outline"}
              size="sm"
              onClick={() => setShowPitch((value) => !value)}
            >
              <CircleDot className="size-3.5" />
              Pitch
            </Button>
            <Button variant="outline" size="icon" onClick={() => setResetNonce((value) => value + 1)} aria-label="Reset camera">
              <RotateCcw className="size-3.5" />
            </Button>
          </div>
          {!drive.valid ? (
            <div className="absolute bottom-4 left-4 font-mono text-[11px] tracking-[0.08em] text-accent">
              Belt shorter than the larger pitch circle
            </div>
          ) : null}
          {exporting ? (
            <div className="pointer-events-none absolute bottom-4 right-4 font-mono text-[10px] tracking-[0.18em] text-muted-foreground uppercase">
              Writing solid
            </div>
          ) : null}
          {exportError ? (
            <div
              role="alert"
              className="absolute bottom-4 left-4 flex max-w-md items-start gap-3 border border-accent bg-surface px-3 py-2 font-mono text-[11px] text-primary"
            >
              <span>{exportError}</span>
              <button type="button" className="text-muted-foreground uppercase" onClick={() => setExportError(null)}>
                Close
              </button>
            </div>
          ) : null}
        </main>

        <aside className="min-h-0 overflow-y-auto border-line bg-surface px-4 py-4 lg:border-l">
          <ResultsPanel
            drive={drive}
            standard={standard}
            mode={mode}
            generated={generated}
            targetCenterMm={safeTarget}
            matches={matches}
            selectedTeeth={activeBelt}
            onSelectMatch={setSelectedMatch}
            pulleyLabel={partName(exportTarget)}
            holeDiameterMm={holeDiameterMm}
            onHoleDiameter={setHoleDiameterMm}
            exportTarget={exportTarget}
            onExportTarget={setExportTarget}
            onExportStl={() => {
              void saveCad(exportTarget, "stl");
            }}
            onExportStep={() => {
              void saveCad(exportTarget, "step");
            }}
            onExportProfile={() => {
              const built = exportMesh(exportTarget);
              const name = partName(exportTarget);
              downloadBuffer(
                profileDxf(built.outer, built.bore, name),
                `${name}-profile.dxf`,
                "application/dxf",
              );
            }}
            onExportPlate={() => {
              if (!drive.valid) return;
              downloadBuffer(
                plateDxf(drive, holeDiameterMm, standard.name),
                `pitchline-plate-c${drive.centerMm.toFixed(2)}.dxf`,
                "application/dxf",
              );
            }}
            beltWidthMm={safeBelt}
            onExportBeltStl={() => {
              saveBelt("stl");
            }}
            onExportBeltStep={() => {
              saveBelt("step");
            }}
          />
          <div className="mt-4 border-t border-line pt-3 font-mono text-[10px] leading-relaxed tracking-[0.04em] text-muted-foreground">
            Plate holes {PLATE_HOLES.map((hole) => hole.diameterMm).join(" · ")} mm. Confirm the belt
            with your vendor before cutting plates.
          </div>
        </aside>
      </div>
    </div>
  );
}

"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, CircleDot, RotateCcw } from "lucide-react";
import { DriveControls } from "@/components/calculator/drive-controls";
import { MotionBar, spinRpm } from "@/components/calculator/motion-bar";
import { GearStudio } from "@/components/calculator/gear-studio";
import { HerringboneStudio } from "@/components/calculator/herringbone-studio";
import { ResultsPanel } from "@/components/calculator/results-panel";
import { StudioTools, type StudioTool } from "@/components/calculator/studio-tools";
import { Button } from "@/components/ui/button";
import { analyzeDrive, generateBeltFromCenter, generateBeltFromLength } from "@/lib/cad-math/belt";
import { buildPulleyMesh } from "@/lib/cad-math/mesh";
import { beltsFor, standardById } from "@/lib/cad-math/standards";
import type {
  BoreId,
  CalculatorMode,
  FlangeMode,
  PitchStandardId,
  PulleyConfig,
} from "@/lib/cad-math/types";
import { downloadBuffer } from "@/lib/exporters/download";
import { plateDxf, profileDxf } from "@/lib/exporters/dxf";
import { useDevice, useLength, useSetupHistory } from "@/components/device-memory";
import { clamp } from "@/lib/utils";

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

const PULLEY_BORES = new Set(["round-5", "round-6", "round-8", "round-half", "rev-hex-5", "hex-half", "maxhex-half", "rex-8"]);
const PULLEY_FLANGES = new Set(["none", "single", "double"]);
const PULLEY_STANDARDS = new Set(["gt2-2mm", "gt2-3mm", "htd-5m"]);

function pulleyNumber(value: unknown, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function parsePulley(raw: Record<string, unknown> | undefined) {
  if (!raw) return null;
  const mode = raw.mode === "from-center" || raw.mode === "from-length" ? raw.mode : null;
  const standardId =
    typeof raw.standardId === "string" && PULLEY_STANDARDS.has(raw.standardId) ? (raw.standardId as PitchStandardId) : null;
  const bore1 = typeof raw.bore1 === "string" && PULLEY_BORES.has(raw.bore1) ? (raw.bore1 as BoreId) : null;
  const bore2 = typeof raw.bore2 === "string" && PULLEY_BORES.has(raw.bore2) ? (raw.bore2 as BoreId) : null;
  const flange1 = typeof raw.flange1 === "string" && PULLEY_FLANGES.has(raw.flange1) ? (raw.flange1 as FlangeMode) : null;
  const flange2 = typeof raw.flange2 === "string" && PULLEY_FLANGES.has(raw.flange2) ? (raw.flange2 as FlangeMode) : null;
  const z1 = pulleyNumber(raw.z1, 8, 120);
  const z2 = pulleyNumber(raw.z2, 8, 120);
  const beltLengthMm = pulleyNumber(raw.beltLengthMm, 40, 2500);
  const targetCenterMm = pulleyNumber(raw.targetCenterMm, 10, 800);
  const faceWidthMm = pulleyNumber(raw.faceWidthMm, 4, 30);
  const beltWidthMm = pulleyNumber(raw.beltWidthMm, 3, 30);
  const clearanceMm = pulleyNumber(raw.clearanceMm, 0, 0.4);
  const flangeThicknessMm = pulleyNumber(raw.flangeThicknessMm, 0.6, 5);
  const flangeExtensionMm = pulleyNumber(raw.flangeExtensionMm, 0.4, 8);
  const holeDiameterMm = pulleyNumber(raw.holeDiameterMm, 1, 80);
  if (
    !mode ||
    !standardId ||
    !bore1 ||
    !bore2 ||
    !flange1 ||
    !flange2 ||
    z1 == null ||
    z2 == null ||
    beltLengthMm == null ||
    targetCenterMm == null ||
    faceWidthMm == null ||
    beltWidthMm == null ||
    clearanceMm == null ||
    flangeThicknessMm == null ||
    flangeExtensionMm == null ||
    holeDiameterMm == null
  ) {
    return null;
  }
  return {
    mode: mode as CalculatorMode,
    standardId,
    z1,
    z2,
    beltLengthMm,
    targetCenterMm,
    bore1,
    bore2,
    flange1,
    flange2,
    faceWidthMm,
    beltWidthMm,
    clearanceMm,
    flangeThicknessMm,
    flangeExtensionMm,
    holeDiameterMm,
    rpm: typeof raw.rpm === "string" ? raw.rpm.slice(0, 12) : "",
  };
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
  const [playing, setPlaying] = useState(true);
  const [showPitch, setShowPitch] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [tool, setTool] = useState<StudioTool>("pulleys");
  const [rpm, setRpm] = useState("");
  const { hydrated, draftFor, generationFor, pendingTool, clearPendingTool } = useDevice();
  const [settled, setSettled] = useState(false);
  const seenPulley = useRef(0);

  const applyPulley = (draft: NonNullable<ReturnType<typeof parsePulley>>) => {
    setMode(draft.mode);
    setStandardId(draft.standardId);
    setZ1(draft.z1);
    setZ2(draft.z2);
    setBeltLengthMm(draft.beltLengthMm);
    setTargetCenterMm(draft.targetCenterMm);
    setBore1(draft.bore1);
    setBore2(draft.bore2);
    setFlange1(draft.flange1);
    setFlange2(draft.flange2);
    setFaceWidthMm(draft.faceWidthMm);
    setBeltWidthMm(draft.beltWidthMm);
    setClearanceMm(draft.clearanceMm);
    setFlangeThicknessMm(draft.flangeThicknessMm);
    setFlangeExtensionMm(draft.flangeExtensionMm);
    setHoleDiameterMm(draft.holeDiameterMm);
    setRpm(draft.rpm);
  };

  useEffect(() => {
    if (!hydrated || settled) return;
    const draft = parsePulley(draftFor("pulleys"));
    if (draft) applyPulley(draft);
    setSettled(true);
  }, [hydrated, settled, draftFor]);

  const pulleyGen = generationFor("pulleys");
  useEffect(() => {
    if (!settled || pulleyGen === seenPulley.current) return;
    seenPulley.current = pulleyGen;
    const draft = parsePulley(draftFor("pulleys"));
    if (draft) applyPulley(draft);
  }, [settled, pulleyGen, draftFor]);

  useEffect(() => {
    if (!pendingTool) return;
    setTool(pendingTool);
    clearPendingTool();
  }, [pendingTool, clearPendingTool]);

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
  const activeBelt = generated.teeth;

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

  const pulleyParams = useMemo(
    () => ({
      mode,
      standardId,
      z1: safeZ1,
      z2: safeZ2,
      beltLengthMm: safeLength,
      targetCenterMm: safeTarget,
      bore1,
      bore2,
      flange1,
      flange2,
      faceWidthMm: safeFace,
      beltWidthMm: safeBelt,
      clearanceMm: safeClearance,
      flangeThicknessMm: safeFlangeT,
      flangeExtensionMm: safeFlangeE,
      holeDiameterMm,
      rpm,
    }),
    [
      mode,
      standardId,
      safeZ1,
      safeZ2,
      safeLength,
      safeTarget,
      bore1,
      bore2,
      flange1,
      flange2,
      safeFace,
      safeBelt,
      safeClearance,
      safeFlangeT,
      safeFlangeE,
      holeDiameterMm,
      rpm,
    ],
  );
  const pulleyFacts = useMemo(
    () => [
      { label: "Teeth", text: `${safeZ1} / ${safeZ2}` },
      { label: "Center", mm: drive.centerMm },
      { label: "Belt", mm: drive.beltLengthMm },
    ],
    [safeZ1, safeZ2, drive.centerMm, drive.beltLengthMm],
  );
  useSetupHistory(tool === "pulleys" ? "pulleys" : "", standard.name, pulleyFacts, pulleyParams, settled, pulleyGen);
  const { unit, len } = useLength();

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
    <div className="relative z-10 flex h-full min-h-0 flex-col overflow-hidden">
      {tool === "pulleys" && !settled ? (
        <div className="grid min-h-0 flex-1 place-items-center text-sm text-muted-foreground">Starting…</div>
      ) : tool === "pulleys" ? (
      <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_minmax(0,1fr)_332px]">
        <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
          <StudioTools tool={tool} onTool={setTool} />
          <DriveControls
            mode={mode}
            onMode={setMode}
            standardId={standardId}
            onStandard={chooseStandard}
            standard={standard}
            z1={safeZ1}
            z2={safeZ2}
            onZ1={(value) => setZ1(Math.round(value))}
            onZ2={(value) => setZ2(Math.round(value))}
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
            onBeltTeeth={(teeth) => setBeltLengthMm(teeth * standard.pitchMm)}
            targetCenterMm={safeTarget}
            onTarget={(value) => setTargetCenterMm(clamp(value, 10, 800))}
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
            spinRpm={spinRpm(rpm, playing)}
          />
          <div className="pointer-events-none absolute top-4 left-4">
            <div className="font-mono text-[13px] text-primary">
              {standard.name} · {activeBelt}T · {len(drive.beltLengthMm, 0)} {unit}
            </div>
            <div className="mt-1 font-mono text-[13px] text-muted-foreground">
              {drive.valid ? `${len(drive.centerMm)} ${unit} center` : "Belt too short"}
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
          <MotionBar rpm={rpm} ratio={safeZ2 / safeZ1} playing={playing} onPlaying={setPlaying} />
          {!drive.valid ? (
            <div className="absolute bottom-4 left-4 text-[13px] text-accent">Belt too short</div>
          ) : null}
          {exporting ? (
            <div className="pointer-events-none absolute bottom-4 right-4 text-[13px] text-muted-foreground">
              Saving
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

        <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
          <ResultsPanel
            drive={drive}
            standard={standard}
            mode={mode}
            generated={generated}
            targetCenterMm={safeTarget}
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
            rpm={rpm}
            onRpm={setRpm}
            ratio={safeZ2 / safeZ1}
          />
        </aside>
      </div>
      ) : tool === "herringbone" ? (
        <HerringboneStudio onTool={setTool} />
      ) : (
        <GearStudio tool={tool} onTool={setTool} />
      )}
    </div>
  );
}

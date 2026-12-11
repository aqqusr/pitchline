"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, CircleDot, RotateCcw } from "lucide-react";
import { Formula } from "@/components/calculator/formula-block";
import { MotionBar, spinRpm } from "@/components/calculator/motion-bar";
import { GearExportBar, downloadGearDxf, useGearExport, type GearFile } from "@/components/calculator/gear-export";
import { SpeedReadout } from "@/components/calculator/results-panel";
import { StudioTools, type StudioTool } from "@/components/calculator/studio-tools";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { LengthControl, useDevice, useLength, useSetupHistory } from "@/components/device-memory";
import { buildPart, doubleHelicalSpec, partMesh } from "@/lib/cad-math/generators";
import { gearRatioLabel } from "@/lib/calc/engineering";
import { helicalSheet } from "@/lib/formulas/gear-report";
import { BORE_PROFILES, boreById } from "@/lib/cad-math/standards";
import type { BoreId, MeshData } from "@/lib/cad-math/types";
import { downloadText } from "@/lib/exporters/download";
import { formatLength } from "@/lib/units";

const SolidViewport = dynamic(
  () => import("@/components/canvas/gear-scene").then((mod) => mod.SolidViewport),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">Starting viewport…</div>
    ),
  },
);

const HELICAL_BORES = new Set(["round-5", "round-6", "round-8", "round-half", "rev-hex-5", "hex-half", "maxhex-half", "rex-8"]);

function helicalText(value: unknown) {
  return typeof value === "string" && value.length <= 24 ? value : null;
}

function parseHelical(raw: Record<string, unknown> | undefined) {
  if (!raw) return null;
  const moduleMm = helicalText(raw.moduleMm);
  const teeth = helicalText(raw.teeth);
  const mate = helicalText(raw.mate);
  const helix = helicalText(raw.helix);
  const face = helicalText(raw.face);
  const pressure = helicalText(raw.pressure);
  const tipMm = helicalText(raw.tipMm);
  const boreId = typeof raw.boreId === "string" && HELICAL_BORES.has(raw.boreId) ? (raw.boreId as BoreId) : null;
  const clearanceMm = typeof raw.clearanceMm === "number" && raw.clearanceMm >= 0 && raw.clearanceMm <= 0.3 ? raw.clearanceMm : null;
  if (!moduleMm || !teeth || !mate || !helix || !face || !pressure || !tipMm || !boreId || clearanceMm == null) return null;
  return {
    moduleMm,
    teeth,
    mate,
    helix,
    face,
    pressure,
    tipMm,
    boreId,
    clearanceMm,
    rpm: typeof raw.rpm === "string" ? raw.rpm.slice(0, 12) : "",
  };
}

const EMPTY: MeshData = { positions: new Float32Array(), indices: new Uint32Array() };
const CREAM = "#C8BBA8";
const BURGUNDY = "#7A1D2E";

function placeMesh(mesh: MeshData, x: number, rotation: number): MeshData {
  const positions = new Float32Array(mesh.positions);
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  for (let index = 0; index < positions.length; index += 3) {
    const px = positions[index];
    const py = positions[index + 1];
    positions[index] = px * cos - py * sin + x;
    positions[index + 1] = px * sin + py * cos;
  }
  return { positions, indices: mesh.indices };
}

function Field({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  step?: number;
  min: number;
  max: number;
}) {
  const numeric = Number(value);
  const shown = Number.isFinite(numeric) ? numeric : min;
  return (
    <label className="block space-y-1.5">
      <span className="flex items-center justify-between gap-3">
        <Label>{label}</Label>
        <Input
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-8 w-24 text-right"
        />
      </span>
      <Slider
        min={min}
        max={max}
        step={step}
        value={[Math.min(max, Math.max(min, Number.isFinite(shown) ? shown : min))]}
        onValueChange={([next]) => onChange(String(next))}
      />
    </label>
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

export function HerringboneStudio({ onTool }: { onTool: (tool: StudioTool) => void }) {
  const [moduleMm, setModuleMm] = useState("2");
  const [teeth, setTeeth] = useState("20");
  const [mate, setMate] = useState("40");
  const [helix, setHelix] = useState("15");
  const [face, setFace] = useState("15");
  const [pressure, setPressure] = useState("20");
  const [tipMm, setTipMm] = useState("0.2");
  const [boreId, setBoreId] = useState<BoreId>("round-8");
  const [clearanceMm, setClearanceMm] = useState(0.1);
  const [member, setMember] = useState("a");
  const [rpm, setRpm] = useState("");
  const [wireframe, setWireframe] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [showPitch, setShowPitch] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const exporter = useGearExport();
  const { hydrated, draftFor, generationFor } = useDevice();
  const [settled, setSettled] = useState(false);
  const seenHelical = useRef(0);
  const helicalGen = generationFor("herringbone");

  const applyHelical = (draft: NonNullable<ReturnType<typeof parseHelical>>) => {
    setModuleMm(draft.moduleMm);
    setTeeth(draft.teeth);
    setMate(draft.mate);
    setHelix(draft.helix);
    setFace(draft.face);
    setPressure(draft.pressure);
    setTipMm(draft.tipMm);
    setBoreId(draft.boreId);
    setClearanceMm(draft.clearanceMm);
    setRpm(draft.rpm);
  };

  useEffect(() => {
    if (!hydrated || settled) return;
    const draft = parseHelical(draftFor("herringbone"));
    if (draft) applyHelical(draft);
    setSettled(true);
  }, [hydrated, settled, draftFor]);

  useEffect(() => {
    if (!settled || helicalGen === seenHelical.current) return;
    seenHelical.current = helicalGen;
    const draft = parseHelical(draftFor("herringbone"));
    if (draft) applyHelical(draft);
  }, [settled, helicalGen, draftFor]);

  const askedBore = boreById(boreId).sizeMm + clearanceMm * 2;
  const spec = useMemo(
    () =>
      doubleHelicalSpec({
        module: Number(moduleMm),
        teeth: Number(teeth),
        helix: Number(helix),
        bore: askedBore,
        face: Number(face),
        pressure: Number(pressure),
        tip: Number(tipMm),
      }),
    [moduleMm, teeth, helix, askedBore, face, pressure, tipMm],
  );
  const mateTeeth = Math.min(120, Math.max(17, Math.round(Number(mate) || 40)));
  const center = ((spec.teeth + mateTeeth) * spec.transverse) / 2;
  const { unit, len } = useLength();
  const helicalParams = useMemo(
    () => ({ moduleMm, teeth, mate, helix, face, pressure, tipMm, boreId, clearanceMm, rpm }),
    [moduleMm, teeth, mate, helix, face, pressure, tipMm, boreId, clearanceMm, rpm],
  );
  const helicalFacts = useMemo(
    () => [
      { label: "Module", mm: spec.moduleMm },
      { label: "Teeth", text: String(spec.teeth) },
      { label: "Helix", text: `${spec.helix}°` },
      { label: "Gear 2", text: String(mateTeeth) },
      { label: "Bore", text: boreById(boreId).name },
      { label: "Face", mm: spec.face },
      { label: "Tip", mm: spec.tipD },
    ],
    [spec, mateTeeth, boreId],
  );
  useSetupHistory("herringbone", "Double helical", helicalFacts, helicalParams, settled, helicalGen);

  const bodies = useMemo(() => {
    const build = (count: number, hand: "left" | "right") => {
      const model = buildPart(
        "herringbone",
        {
          module: String(spec.moduleMm),
          teeth: String(count),
          helix: String(spec.helix),
          bore: "0",
          face: String(spec.face),
          pressure: String(spec.pressureDeg),
          tip: String(spec.tipRadiusMm),
          boreId,
          clearance: String(clearanceMm),
          hand,
        },
        "preview",
      );
      return model ? partMesh(model, "preview") : EMPTY;
    };
    const half = center / 2;
    return [
      { mesh: placeMesh(build(spec.teeth, "right"), -half, 0), color: CREAM, pitchRadius: spec.pitchD / 2, x: -half, ratio: 1 },
      {
        mesh: placeMesh(build(mateTeeth, "left"), half, -(Math.PI - Math.PI / mateTeeth)),
        color: BURGUNDY,
        pitchRadius: (mateTeeth * spec.transverse) / 2,
        x: half,
        ratio: -spec.teeth / mateTeeth,
      },
    ];
  }, [spec, mateTeeth, center, boreId, clearanceMm]);

  const currentFile = (): GearFile => {
    const count = member === "b" ? mateTeeth : spec.teeth;
    return {
      part: "herringbone",
      name: `pitchline-herringbone-m${spec.moduleMm}-z${count}`,
      module: spec.moduleMm,
      teeth: count,
      face: spec.face,
      helix: spec.helix,
      pressure: spec.pressureDeg,
      tip: spec.tipRadiusMm,
      boreId,
      clearance: clearanceMm,
      hand: member === "b" ? "left" : "right",
    };
  };

  if (!settled) {
    return <div className="grid min-h-0 flex-1 place-items-center text-sm text-muted-foreground">Starting…</div>;
  }

  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_minmax(0,1fr)_332px]">
      <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
        <StudioTools tool="herringbone" onTool={onTool} />
        <div className="space-y-4">
          <LengthControl
            label="Module"
            mm={Number.isFinite(Number(moduleMm)) ? Number(moduleMm) : 2}
            minMm={0.1}
            maxMm={6}
            stepMm={0.1}
            onMm={(value) => setModuleMm(String(Number(value.toFixed(4))))}
          />
          <Field label="Gear 1" value={teeth} onChange={setTeeth} min={17} max={120} />
          <Field label="Gear 2" value={mate} onChange={setMate} min={17} max={120} />
          <LengthControl
            label="Center distance"
            mm={center}
            minMm={10}
            maxMm={400}
            stepMm={0.5}
            onMm={(value) => {
              const beta = (spec.helix * Math.PI) / 180;
              const next = (2 * value * Math.cos(beta)) / (spec.teeth + mateTeeth);
              setModuleMm(String(Number(Math.min(6, Math.max(0.1, next)).toFixed(4))));
            }}
          />
          <Field label="Helix angle" value={helix} onChange={setHelix} min={5} max={45} />
          <Field label="Pressure angle" value={pressure} onChange={setPressure} min={14.5} max={25} step={0.5} />
          <LengthControl
            label="Tip round"
            mm={spec.tipRadiusMm}
            minMm={0}
            maxMm={Math.max(0.2, spec.moduleMm * 0.45)}
            stepMm={0.05}
            onMm={(value) => setTipMm(String(Number(value.toFixed(3))))}
          />
          <LengthControl
            label="Face width"
            mm={Number.isFinite(Number(face)) ? Number(face) : 15}
            minMm={1}
            maxMm={50}
            stepMm={0.1}
            onMm={(value) => setFace(String(Number(value.toFixed(4))))}
          />
          <label className="block space-y-1.5">
            <Label>Bore</Label>
            <select
              value={boreId}
              onChange={(event) => setBoreId(event.target.value as BoreId)}
              className="h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-xs text-primary outline-none focus:border-accent"
            >
              {BORE_PROFILES.map((bore) => (
                <option key={bore.id} value={bore.id}>
                  {bore.name}
                </option>
              ))}
            </select>
          </label>
          <LengthControl label="Bore clearance" mm={clearanceMm} minMm={0} maxMm={0.3} stepMm={0.01} onMm={setClearanceMm} />
        </div>
      </aside>

      <main className="relative min-h-[440px] bg-canvas lg:min-h-0">
        <SolidViewport
          bodies={bodies}
          pitchRadius={spec.pitchD / 2}
          face={spec.face}
          wireframe={wireframe}
          showPitch={showPitch}
          resetNonce={resetNonce}
          spinRpm={spinRpm(rpm, playing)}
        />
        <div className="pointer-events-none absolute top-4 left-4 font-mono text-[13px] text-primary">
          Double helical · m{len(spec.moduleMm)} · {spec.teeth}/{mateTeeth}T · β{spec.helix.toFixed(0)}°
        </div>
        <div className="absolute top-4 right-4 flex gap-1">
          <Button variant={wireframe ? "secondary" : "outline"} size="sm" onClick={() => setWireframe((value) => !value)}>
            <Box className="size-3.5" />
            {wireframe ? "Solid" : "Wire"}
          </Button>
          <Button variant={showPitch ? "secondary" : "outline"} size="sm" onClick={() => setShowPitch((value) => !value)}>
            <CircleDot className="size-3.5" />
            Pitch
          </Button>
          <Button variant="outline" size="icon" onClick={() => setResetNonce((value) => value + 1)} aria-label="Reset camera">
            <RotateCcw className="size-3.5" />
          </Button>
        </div>
        <MotionBar rpm={rpm} ratio={mateTeeth / spec.teeth} playing={playing} onPlaying={setPlaying} />
        {exporter.busy ? (
          <div className="pointer-events-none absolute bottom-4 right-4 text-[13px] text-muted-foreground">Saving</div>
        ) : null}
        {exporter.note ? (
          <div role="alert" className="absolute bottom-4 left-4 max-w-md border border-accent bg-surface px-3 py-2 text-[13px] text-primary">
            {exporter.note}
          </div>
        ) : null}
      </main>

      <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
        <div className="space-y-5">
          <div>
            <div className="text-[13px] text-muted-foreground">Tip diameter</div>
            <div className="mt-1 border-b border-line pb-3 font-mono text-[2rem] leading-none text-primary">
              {len(spec.tipD)}
              <span className="ml-1.5 text-sm text-muted-foreground">{unit}</span>
            </div>
          </div>
          {spec.boreLimited ? (
            <p className="border-l-2 border-accent px-2 text-[13px] text-primary">
              Bore held at {len(spec.bore)} {unit} so it stays inside the root.
            </p>
          ) : null}
          <SpeedReadout ratioLabel={gearRatioLabel(mateTeeth / spec.teeth)} ratio={mateTeeth / spec.teeth} rpm={rpm} onRpm={setRpm} />
          <div className="grid grid-cols-2 gap-x-5">
            <Stat label="Pitch diameter" value={len(spec.pitchD)} unit={unit} />
            <Stat label="Root diameter" value={len(spec.rootD)} unit={unit} />
            <Stat label="Lead" value={len(spec.lead)} unit={unit} />
            <Stat label="Transverse module" value={len(spec.transverse)} unit={unit} />
            <Stat label="Axial pitch" value={len(spec.axialPitch)} unit={unit} />
            <Stat label="Virtual teeth" value={spec.virtualTeeth.toFixed(1)} />
            <Stat label="Center" value={len(center)} unit={unit} />
            <Stat label="Bore" value={boreById(boreId).name} />
            <Stat label="Face width" value={len(spec.face)} unit={unit} />
          </div>
          <details className="group">
            <summary className="cursor-pointer text-[13px] text-primary">Formulas</summary>
            <div className="mt-2 space-y-2">
              <Formula
                display
                tex={String.raw`m_t=\frac{${formatLength(spec.moduleMm, unit)}}{\cos ${spec.helix.toFixed(1)}^\circ}=${formatLength(spec.transverse, unit)}\,\mathrm{${unit}}`}
              />
              <Formula
                display
                tex={String.raw`d_1=${spec.teeth}\times ${formatLength(spec.transverse, unit)}=${formatLength(spec.pitchD, unit)}\,\mathrm{${unit}}`}
              />
              <Formula
                display
                tex={String.raw`d_2=${mateTeeth}\times ${formatLength(spec.transverse, unit)}=${formatLength(mateTeeth * spec.transverse, unit)}\,\mathrm{${unit}}`}
              />
              <Formula
                display
                tex={String.raw`d_a=${formatLength(spec.pitchD, unit)}+2\times ${formatLength(spec.moduleMm, unit)}=${formatLength(spec.tipD, unit)}\,\mathrm{${unit}}`}
              />
              <Formula
                display
                tex={String.raw`d_f=${formatLength(spec.pitchD, unit)}-2.5\times ${formatLength(spec.moduleMm, unit)}=${formatLength(spec.rootD, unit)}\,\mathrm{${unit}}`}
              />
              <Formula
                display
                tex={String.raw`L=\frac{\pi\times ${formatLength(spec.pitchD, unit)}}{\tan ${spec.helix.toFixed(1)}^\circ}=${formatLength(spec.lead, unit)}\,\mathrm{${unit}}`}
              />
            </div>
          </details>
          <GearExportBar
            choices={[
              { id: "a", label: "Gear 1" },
              { id: "b", label: "Gear 2" },
            ]}
            choice={member}
            onChoice={setMember}
            busy={exporter.busy}
            note={exporter.note}
            onSave={(format) => void exporter.save(format, currentFile())}
            onDxf={() => downloadGearDxf(currentFile())}
            onText={() =>
              downloadText(
                helicalSheet({
                  module: spec.moduleMm,
                  teeth: spec.teeth,
                  mate: mateTeeth,
                  helix: spec.helix,
                  pressure: spec.pressureDeg,
                  tip: spec.tipRadiusMm,
                  face: spec.face,
                  bore: askedBore,
                }),
                `pitchline-herringbone-formulas.txt`,
              )
            }
          />
        </div>
      </aside>
    </div>
  );
}

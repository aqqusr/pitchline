"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Box, CircleDot, RotateCcw } from "lucide-react";
import { Formula } from "@/components/calculator/formula-block";
import { MotionBar, spinRpm } from "@/components/calculator/motion-bar";
import { SpeedReadout } from "@/components/calculator/results-panel";
import { StudioTools, type StudioTool } from "@/components/calculator/studio-tools";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import type { GearPart, GearShaft } from "@/components/canvas/gear-scene";
import { GearExportBar, downloadGearDxf, useGearExport, type GearFile } from "@/components/calculator/gear-export";
import { LengthControl, useDevice, useLength, useSetupHistory } from "@/components/device-memory";
import { gearRatioLabel, gearTrain, planetRotation, planetarySet, ringRotation, spurMesh, type PlanetMember } from "@/lib/calc/engineering";
import { planetarySheet, spurSheet } from "@/lib/formulas/gear-report";
import { BORE_PROFILES } from "@/lib/cad-math/standards";
import type { BoreId } from "@/lib/cad-math/types";
import { downloadText } from "@/lib/exporters/download";
import { formatLength, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

const GearViewport = dynamic(
  () => import("@/components/canvas/gear-scene").then((mod) => mod.GearViewport),
  {
    ssr: false,
    loading: () => (
      <div className="grid h-full place-items-center text-sm text-muted-foreground">Starting viewport…</div>
    ),
  },
);

const CREAM = "#C8BBA8";
const BURGUNDY = "#7A1D2E";
const RING = "#8C8880";

function mateRotation(teeth: number) {
  return Math.PI - Math.PI / teeth;
}

function lengthTex(mm: number, unit: Unit) {
  return `${formatLength(mm, unit)}\\,\\mathrm{${unit}}`;
}

function outputTex(ratio: number, rpm: string) {
  const input = Number(rpm);
  if (rpm.trim() === "" || !Number.isFinite(input) || input < 0 || !Number.isFinite(ratio) || ratio === 0) {
    return String.raw`n_{out}=n_{in}/i`;
  }
  return String.raw`n_{out}=${input.toFixed(1)}/${ratio.toFixed(3)}=${(input / ratio).toFixed(1)}`;
}

function gearFormulaLines(
  module: number,
  live: Array<{ driver: number; driven: number }>,
  meshes: Array<{ pitch1: number; pitch2: number; tip1: number; tip2: number; root1: number; root2: number; centerMm: number }>,
  ratio: number,
  unit: Unit,
  rpm: string,
) {
  const lines = live.flatMap((stage, index) => {
    const mesh = meshes[index];
    const mark = live.length === 1 ? "" : `_{${index + 1}}`;
    const moduleText = formatLength(module, unit);
    const row = [
      String.raw`d${mark}_1=${moduleText}\times ${stage.driver}=${lengthTex(mesh.pitch1, unit)}`,
      String.raw`d${mark}_2=${moduleText}\times ${stage.driven}=${lengthTex(mesh.pitch2, unit)}`,
      String.raw`a${mark}=\frac{${moduleText}}{2}(${stage.driver}+${stage.driven})=${lengthTex(mesh.centerMm, unit)}`,
      String.raw`i${mark}=\frac{${stage.driven}}{${stage.driver}}=${(stage.driven / stage.driver).toFixed(3)}`,
    ];
    if (live.length === 1) {
      row.splice(
        3,
        0,
        String.raw`d_{a1}=${moduleText}(${stage.driver}+2)=${lengthTex(mesh.tip1, unit)}`,
        String.raw`d_{a2}=${moduleText}(${stage.driven}+2)=${lengthTex(mesh.tip2, unit)}`,
        String.raw`d_{f1}=${moduleText}(${stage.driver}-2.5)=${lengthTex(mesh.root1, unit)}`,
        String.raw`d_{f2}=${moduleText}(${stage.driven}-2.5)=${lengthTex(mesh.root2, unit)}`,
      );
    }
    return row;
  });
  if (live.length > 1) lines.push(String.raw`i=${ratio.toFixed(3)}`);
  lines.push(outputTex(ratio, rpm));
  return lines;
}

function planetFormulaLines(sun: number, planet: number, ring: number, signed: number, fixed: PlanetMember, rpm: string) {
  const ratio =
    fixed === "ring"
      ? String.raw`i=\frac{${sun}+${ring}}{${sun}}=${((sun + ring) / sun).toFixed(3)}`
      : fixed === "sun"
        ? String.raw`i=\frac{${sun}+${ring}}{${ring}}=${((sun + ring) / ring).toFixed(3)}`
        : String.raw`i=-\frac{${ring}}{${sun}}=${signed.toFixed(3)}`;
  return [String.raw`z_r=${sun}+2\times ${planet}=${ring}`, ratio, outputTex(signed, rpm)];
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

function num(value: string, min: number, max: number, fallback: number) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const GEAR_BORES = new Set(["round-5", "round-6", "round-8", "round-half", "rev-hex-5", "hex-half", "maxhex-half", "rex-8"]);

function gearText(value: unknown) {
  return typeof value === "string" && value.length <= 24 ? value : null;
}

function parseStages(value: unknown) {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const stages = value.map((item) => {
    if (!item || typeof item !== "object") return null;
    const row = item as Record<string, unknown>;
    const driver = gearText(row.driver);
    const driven = gearText(row.driven);
    return driver && driven ? { driver, driven } : null;
  });
  if (stages.some((item) => !item)) return null;
  return stages as Array<{ driver: string; driven: string }>;
}

function parseSpur(raw: Record<string, unknown> | undefined) {
  if (!raw) return null;
  const stages = parseStages(raw.stages);
  const moduleMm = gearText(raw.moduleMm);
  const pressure = gearText(raw.pressure);
  const tipMm = gearText(raw.tipMm);
  const faceMm = gearText(raw.faceMm);
  const boreId = typeof raw.boreId === "string" && GEAR_BORES.has(raw.boreId) ? (raw.boreId as BoreId) : null;
  const stageCount = raw.stageCount === 1 || raw.stageCount === 2 || raw.stageCount === 3 ? raw.stageCount : null;
  const clearanceMm = typeof raw.clearanceMm === "number" && raw.clearanceMm >= 0 && raw.clearanceMm <= 0.3 ? raw.clearanceMm : null;
  if (!stages || !moduleMm || !pressure || !tipMm || !faceMm || !boreId || !stageCount || clearanceMm == null) return null;
  return { moduleMm, stages, stageCount, pressure, tipMm, faceMm, boreId, clearanceMm, rpm: typeof raw.rpm === "string" ? raw.rpm.slice(0, 12) : "" };
}

function parsePlanetary(raw: Record<string, unknown> | undefined) {
  if (!raw) return null;
  const moduleMm = gearText(raw.moduleMm);
  const sun = gearText(raw.sun);
  const planet = gearText(raw.planet);
  const count = gearText(raw.count);
  const pressure = gearText(raw.pressure);
  const tipMm = gearText(raw.tipMm);
  const faceMm = gearText(raw.faceMm);
  const fixed = raw.fixed === "ring" || raw.fixed === "sun" || raw.fixed === "carrier" ? raw.fixed : null;
  const boreId = typeof raw.boreId === "string" && GEAR_BORES.has(raw.boreId) ? (raw.boreId as BoreId) : null;
  const clearanceMm = typeof raw.clearanceMm === "number" && raw.clearanceMm >= 0 && raw.clearanceMm <= 0.3 ? raw.clearanceMm : null;
  if (!moduleMm || !sun || !planet || !count || !pressure || !tipMm || !faceMm || !fixed || !boreId || clearanceMm == null) return null;
  return {
    moduleMm,
    sun,
    planet,
    count,
    fixed: fixed as PlanetMember,
    pressure,
    tipMm,
    faceMm,
    boreId,
    clearanceMm,
    rpm: typeof raw.rpm === "string" ? raw.rpm.slice(0, 12) : "",
  };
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

export function GearStudio({
  tool,
  onTool,
}: {
  tool: Exclude<StudioTool, "pulleys">;
  onTool: (tool: StudioTool) => void;
}) {
  const [moduleMm, setModuleMm] = useState("2");
  const [stages, setStages] = useState([
    { driver: "20", driven: "40" },
    { driver: "20", driven: "60" },
    { driver: "18", driven: "36" },
  ]);
  const [stageCount, setStageCount] = useState(1);
  const [sun, setSun] = useState("20");
  const [planet, setPlanet] = useState("25");
  const [count, setCount] = useState("3");
  const [fixed, setFixed] = useState<PlanetMember>("ring");
  const [rpm, setRpm] = useState("");
  const [wireframe, setWireframe] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [showPitch, setShowPitch] = useState(true);
  const [resetNonce, setResetNonce] = useState(0);
  const [pressure, setPressure] = useState("20");
  const [tipMm, setTipMm] = useState("0.2");
  const [faceMm, setFaceMm] = useState("8");
  const [boreId, setBoreId] = useState<BoreId>("round-8");
  const [clearanceMm, setClearanceMm] = useState(0.1);
  const [member, setMember] = useState("a");
  const exporter = useGearExport();
  const { hydrated, draftFor, generationFor } = useDevice();
  const [settled, setSettled] = useState(false);
  const [aligned, setAligned] = useState(tool);
  const seenSpur = useRef(0);
  const seenPlanet = useRef(0);

  const applyShared = (draft: { moduleMm: string; pressure: string; tipMm: string; faceMm: string; boreId: BoreId; clearanceMm: number; rpm: string }) => {
    setModuleMm(draft.moduleMm);
    setPressure(draft.pressure);
    setTipMm(draft.tipMm);
    setFaceMm(draft.faceMm);
    setBoreId(draft.boreId);
    setClearanceMm(draft.clearanceMm);
    setRpm(draft.rpm);
  };

  useEffect(() => {
    if (!hydrated || settled) return;
    const spur = parseSpur(draftFor("spur"));
    const planetary = parsePlanetary(draftFor("planetary"));
    if (spur) {
      setStages(spur.stages);
      setStageCount(spur.stageCount);
    }
    if (planetary) {
      setSun(planetary.sun);
      setPlanet(planetary.planet);
      setCount(planetary.count);
      setFixed(planetary.fixed);
    }
    const active = tool === "spur" ? spur : planetary;
    if (active) applyShared(active);
    setSettled(true);
  }, [hydrated, settled, draftFor, tool]);

  const spurGen = generationFor("spur");
  const planetGen = generationFor("planetary");
  useEffect(() => {
    if (!settled || aligned === tool) return;
    const fallback = { moduleMm: "2", pressure: "20", tipMm: "0.2", faceMm: "8", boreId: "round-8" as BoreId, clearanceMm: 0.1, rpm: "" };
    if (tool === "spur") {
      const spur = parseSpur(draftFor("spur"));
      if (spur) {
        setStages(spur.stages);
        setStageCount(spur.stageCount);
        applyShared(spur);
      } else applyShared(fallback);
    } else {
      const planetary = parsePlanetary(draftFor("planetary"));
      if (planetary) {
        setSun(planetary.sun);
        setPlanet(planetary.planet);
        setCount(planetary.count);
        setFixed(planetary.fixed);
        applyShared(planetary);
      } else applyShared(fallback);
    }
    setAligned(tool);
  }, [tool, settled, aligned, draftFor]);
  useEffect(() => {
    if (!settled || spurGen === seenSpur.current) return;
    seenSpur.current = spurGen;
    const spur = parseSpur(draftFor("spur"));
    if (!spur) return;
    setStages(spur.stages);
    setStageCount(spur.stageCount);
    applyShared(spur);
  }, [settled, spurGen, draftFor]);
  useEffect(() => {
    if (!settled || planetGen === seenPlanet.current) return;
    seenPlanet.current = planetGen;
    const planetary = parsePlanetary(draftFor("planetary"));
    if (!planetary) return;
    setSun(planetary.sun);
    setPlanet(planetary.planet);
    setCount(planetary.count);
    setFixed(planetary.fixed);
    applyShared(planetary);
  }, [settled, planetGen, draftFor]);

  const module = num(moduleMm, 0.5, 6, 2);
  const pressureDeg = num(pressure, 14.5, 25, 20);
  const tipRadius = Math.min(module * 0.45, num(tipMm, 0, 2, 0.2));
  const face = num(faceMm, 3, 24, 8);
  const clearance = Math.min(0.3, Math.max(0, clearanceMm));
  const tooth = { pressureDeg, tipRadiusMm: tipRadius, boreId, clearanceMm: clearance, bore: 0 };

  const model = useMemo(() => {
    const parts: GearPart[] = [];
    const shafts: GearShaft[] = [];
    if (tool === "spur") {
      let cursor = 0;
      const live = stages.slice(0, stageCount).map((stage) => ({
        driver: Math.round(num(stage.driver, 12, 80, 20)),
        driven: Math.round(num(stage.driven, 12, 80, 40)),
      }));
      let shaftRatio = 1;
      live.forEach((stage, index) => {
        const z = index * (face + 2);
        const center = (module * (stage.driver + stage.driven)) / 2;
        const driverRatio = shaftRatio;
        const drivenRatio = -shaftRatio * (stage.driver / stage.driven);
        parts.push({
          kind: "spur",
          module,
          teeth: stage.driver,
          x: cursor,
          y: 0,
          z,
          rotation: 0,
          ratio: driverRatio,
          color: CREAM,
          ...tooth,
        });
        parts.push({
          kind: "spur",
          module,
          teeth: stage.driven,
          x: cursor + center,
          y: 0,
          z,
          rotation: mateRotation(stage.driven),
          ratio: drivenRatio,
          color: BURGUNDY,
          ...tooth,
        });
        if (index > 0) {
          const lower = (index - 1) * (face + 2);
          shafts.push({ x: cursor, y: 0, z0: lower + face * 0.2, z1: z + face * 0.8, ratio: driverRatio });
        }
        shaftRatio = drivenRatio;
        cursor += center;
      });
      const xs = parts.flatMap((part) => (part.kind === "spur" ? [part.x] : []));
      const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
      for (const part of parts) {
        if (part.kind === "spur") part.x -= mid;
      }
      for (const shaft of shafts) shaft.x -= mid;
    } else {
      const sunTeeth = Math.round(num(sun, 12, 48, 20));
      const planetTeeth = Math.round(num(planet, 12, 36, 25));
      const planets = Math.round(num(count, 2, 6, 3));
      const set = planetarySet(module, sunTeeth, planetTeeth, planets, fixed);
      const zs = sunTeeth;
      const zp = planetTeeth;
      const zr = set.ring;
      const sunRatio = fixed === "sun" ? 0 : 1;
      const ringRatio = fixed === "ring" ? 0 : fixed === "sun" ? 1 : -zs / zr;
      const carrierRatio = fixed === "carrier" ? 0 : fixed === "ring" ? zs / (zs + zr) : zr / (zs + zr);
      const planetRatio = -(sunRatio - carrierRatio) * (zs / zp);
      parts.push({
        kind: "spur",
        module,
        teeth: sunTeeth,
        x: 0,
        y: 0,
        z: 0,
        rotation: 0,
        ratio: sunRatio,
        color: BURGUNDY,
        ...tooth,
      });
      for (const place of set.places) {
        const phi = (place.phi * Math.PI) / 180;
        parts.push({
          kind: "spur",
          module,
          teeth: planetTeeth,
          x: place.x,
          y: place.y,
          z: 0,
          rotation: planetRotation(phi, sunTeeth, planetTeeth),
          ratio: planetRatio,
          orbitRatio: carrierRatio,
          color: CREAM,
          ...tooth,
        });
      }
      parts.push({
        kind: "ring",
        module,
        teeth: set.ring,
        outside: set.outsideMm / 2,
        z: 0,
        rotation: ringRotation(planetTeeth, set.ring),
        ratio: ringRatio,
        color: RING,
        pressureDeg,
        tipRadiusMm: tipRadius,
      });
    }
    return { parts, shafts };
  }, [tool, module, face, stages, stageCount, sun, planet, count, fixed, pressureDeg, tipRadius, boreId, clearance]);

  const { unit } = useLength();
  const read = useMemo(() => {
    if (tool === "spur") {
      const live = stages.slice(0, stageCount).map((stage) => ({
        driver: Math.round(num(stage.driver, 12, 80, 20)),
        driven: Math.round(num(stage.driven, 12, 80, 40)),
      }));
      const train = gearTrain(live);
      const meshes = live.map((stage) => spurMesh(module, stage.driver, stage.driven));
      const lines: Array<[string, string, string?]> =
        live.length === 1
          ? [
              ["Center", formatLength(meshes[0].centerMm, unit), unit],
              ["Pitch 1", formatLength(meshes[0].pitch1, unit), unit],
              ["Pitch 2", formatLength(meshes[0].pitch2, unit), unit],
              ["Tip 1", formatLength(meshes[0].tip1, unit), unit],
              ["Tip 2", formatLength(meshes[0].tip2, unit), unit],
            ]
          : [
              ["Stages", String(live.length)],
              ["Efficiency", train.efficiency.toFixed(3)],
              ...meshes.map(
                (mesh, index) =>
                  [`Center ${index + 1}`, formatLength(mesh.centerMm, unit), unit] as [string, string, string],
              ),
            ];
      return {
        ratio: train.ratio,
        label: gearRatioLabel(train.ratio),
        lines,
        note: null as string | null,
        formulas: gearFormulaLines(module, live, meshes, train.ratio, unit, rpm),
      };
    }
    const sunTeeth = Math.round(num(sun, 12, 48, 20));
    const planetTeeth = Math.round(num(planet, 12, 36, 25));
    const planets = Math.round(num(count, 2, 6, 3));
    const set = planetarySet(module, sunTeeth, planetTeeth, planets, fixed);
    const note = !set.feasible
      ? set.adjacent === "hit"
        ? "Planets intersect"
        : set.interference
          ? "Internal interference"
          : "Tooth count does not assemble"
      : set.adjacent === "tight"
        ? "Planet gap is tight"
        : null;
    return {
      ratio: set.signed,
      label: gearRatioLabel(set.signed),
      lines: [
        ["Ring", String(set.ring)],
        ["Center", formatLength(set.centerMm, unit), unit],
        ["Gap", formatLength(set.gapMm, unit), unit],
        ["Outside", formatLength(set.outsideMm, unit), unit],
      ] as Array<[string, string, string?]>,
      note,
      formulas: planetFormulaLines(sunTeeth, planetTeeth, set.ring, set.signed, fixed, rpm),
    };
  }, [tool, module, stages, stageCount, sun, planet, count, fixed, unit, rpm]);

  const caption = tool === "spur" ? (stageCount === 1 ? "Spur mesh" : "Spur train") : "Planetary set";
  const historyTitle = tool === "spur" ? "Spur" : "Planetary";
  const historyFacts = useMemo(() => {
    if (tool === "spur") {
      const live = stages.slice(0, stageCount).map((stage) => ({
        driver: Math.round(num(stage.driver, 12, 80, 20)),
        driven: Math.round(num(stage.driven, 12, 80, 40)),
      }));
      const first = live[0];
      return [
        { label: "Module", mm: module },
        { label: "Teeth", text: live.map((stage) => `${stage.driver}/${stage.driven}`).join(" · ") },
        { label: "Center", mm: spurMesh(module, first.driver, first.driven).centerMm },
      ];
    }
    const sunTeeth = Math.round(num(sun, 12, 48, 20));
    const planetTeeth = Math.round(num(planet, 12, 36, 25));
    const planets = Math.round(num(count, 2, 6, 3));
    const set = planetarySet(module, sunTeeth, planetTeeth, planets, fixed);
    return [
      { label: "Module", mm: module },
      { label: "Teeth", text: `${sunTeeth} / ${planetTeeth} × ${planets}` },
      { label: "Center", mm: set.centerMm },
      { label: "Outside", mm: set.outsideMm },
    ];
  }, [tool, module, stages, stageCount, sun, planet, count, fixed]);
  const gearParams = useMemo(() => {
    if (tool === "spur") {
      return { moduleMm, stages, stageCount, pressure, tipMm, faceMm, boreId, clearanceMm, rpm };
    }
    return { moduleMm, sun, planet, count, fixed, pressure, tipMm, faceMm, boreId, clearanceMm, rpm };
  }, [tool, moduleMm, stages, stageCount, sun, planet, count, fixed, pressure, tipMm, faceMm, boreId, clearanceMm, rpm]);
  useSetupHistory(
    tool,
    historyTitle,
    historyFacts,
    gearParams,
    settled && aligned === tool,
    tool === "spur" ? spurGen : planetGen,
  );

  const currentFile = (): GearFile => {
    if (tool === "planetary") {
      const sunTeeth = Math.round(num(sun, 12, 48, 20));
      const planetTeeth = Math.round(num(planet, 12, 36, 25));
      const set = planetarySet(module, sunTeeth, planetTeeth, Math.round(num(count, 2, 6, 3)), fixed);
      const picked = member === "planet" ? "planet" : member === "ring" ? "ring" : "sun";
      const teeth = picked === "planet" ? planetTeeth : picked === "ring" ? set.ring : sunTeeth;
      return {
        part: picked === "ring" ? "internal" : "spur",
        name: `pitchline-${picked}-m${module}-z${teeth}`,
        module,
        teeth,
        face,
        pressure: pressureDeg,
        tip: tipRadius,
        boreId: picked === "ring" ? undefined : boreId,
        clearance,
        outside: picked === "ring" ? set.outsideMm / 2 : undefined,
      };
    }
    const driver = Math.round(num(stages[0].driver, 12, 80, 20));
    const driven = Math.round(num(stages[0].driven, 12, 80, 40));
    const teeth = member === "b" ? driven : driver;
    return {
      part: "spur",
      name: `pitchline-spur-m${module}-z${teeth}`,
      module,
      teeth,
      face,
      pressure: pressureDeg,
      tip: tipRadius,
      boreId,
      clearance,
    };
  };
  const currentSheet = () => {
    const rpmValue = Number(rpm);
    const speed = Number.isFinite(rpmValue) && rpmValue > 0 ? rpmValue : null;
    if (tool === "planetary") {
      const sunTeeth = Math.round(num(sun, 12, 48, 20));
      const planetTeeth = Math.round(num(planet, 12, 36, 25));
      const planets = Math.round(num(count, 2, 6, 3));
      const set = planetarySet(module, sunTeeth, planetTeeth, planets, fixed);
      return planetarySheet({
        module,
        sun: sunTeeth,
        planet: planetTeeth,
        count: planets,
        fixed,
        pressure: pressureDeg,
        tip: tipRadius,
        face,
        ratio: set.signed,
        rpm: speed,
      });
    }
    const live = stages.slice(0, stageCount).map((stage) => ({
      driver: Math.round(num(stage.driver, 12, 80, 20)),
      driven: Math.round(num(stage.driven, 12, 80, 40)),
    }));
    return spurSheet({ module, stages: live, pressure: pressureDeg, tip: tipRadius, face, rpm: speed });
  };

  if (!settled || aligned !== tool) {
    return <div className="grid min-h-0 flex-1 place-items-center text-sm text-muted-foreground">Starting…</div>;
  }

  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[340px_minmax(0,1fr)_332px]">
      <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
        <StudioTools tool={tool} onTool={onTool} />
        <div className="space-y-4">
          <LengthControl
            label="Module"
            mm={num(moduleMm, 0.5, 6, 2)}
            minMm={0.5}
            maxMm={6}
            stepMm={0.1}
            onMm={(value) => setModuleMm(String(Number(value.toFixed(4))))}
          />
          <LengthControl
            label="Center distance"
            mm={
              tool === "spur"
                ? (module *
                    (Math.round(num(stages[0].driver, 12, 80, 20)) + Math.round(num(stages[0].driven, 12, 80, 40)))) /
                  2
                : (module * (Math.round(num(sun, 12, 48, 20)) + Math.round(num(planet, 12, 36, 25)))) / 2
            }
            minMm={8}
            maxMm={300}
            stepMm={0.5}
            onMm={(value) => {
              const span =
                tool === "spur"
                  ? Math.round(num(stages[0].driver, 12, 80, 20)) + Math.round(num(stages[0].driven, 12, 80, 40))
                  : Math.round(num(sun, 12, 48, 20)) + Math.round(num(planet, 12, 36, 25));
              setModuleMm(String(Number(Math.min(6, Math.max(0.5, (2 * value) / span)).toFixed(4))));
            }}
          />
          {tool === "spur" ? (
            <>
              <div className="grid grid-cols-3 gap-1">
                {[1, 2, 3].map((countStage) => (
                  <button
                    key={countStage}
                    type="button"
                    onClick={() => setStageCount(countStage)}
                    className={cn(
                      "h-8 border text-[13px]",
                      stageCount === countStage
                        ? "border-accent bg-accent text-[#EAE4D9]"
                        : "border-line text-muted-foreground hover:text-primary",
                    )}
                  >
                    {countStage} stage{countStage === 1 ? "" : "s"}
                  </button>
                ))}
              </div>
              {stages.slice(0, stageCount).map((stage, index) => (
                <div key={index} className="space-y-3 border border-line p-3">
                  {stageCount > 1 ? <div className="text-[13px] text-primary">Stage {index + 1}</div> : null}
                  <Field
                    label={stageCount === 1 ? "Gear 1" : "Driver"}
                    value={stage.driver}
                    min={12}
                    max={80}
                    onChange={(value) =>
                      setStages((current) =>
                        current.map((item, itemIndex) => (itemIndex === index ? { ...item, driver: value } : item)),
                      )
                    }
                  />
                  <Field
                    label={stageCount === 1 ? "Gear 2" : "Driven"}
                    value={stage.driven}
                    min={12}
                    max={80}
                    onChange={(value) =>
                      setStages((current) =>
                        current.map((item, itemIndex) => (itemIndex === index ? { ...item, driven: value } : item)),
                      )
                    }
                  />
                </div>
              ))}
            </>
          ) : null}
          {tool === "planetary" ? (
            <>
              <Field label="Sun" value={sun} onChange={setSun} min={12} max={48} />
              <Field label="Planet" value={planet} onChange={setPlanet} min={12} max={36} />
              <Field label="Planets" value={count} onChange={setCount} min={2} max={6} />
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ["ring", "Ring"],
                    ["sun", "Sun"],
                    ["carrier", "Carrier"],
                  ] as Array<[PlanetMember, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFixed(id)}
                    className={cn(
                      "h-8 border text-[13px]",
                      fixed === id
                        ? "border-accent bg-accent text-[#EAE4D9]"
                        : "border-line text-muted-foreground hover:text-primary",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-[12px] text-muted-foreground">Fixed member</p>
            </>
          ) : null}
          <Field label="Pressure angle" value={pressure} onChange={setPressure} min={14.5} max={25} step={0.5} />
          <LengthControl
            label="Tip round"
            mm={tipRadius}
            minMm={0}
            maxMm={Math.max(0.2, module * 0.45)}
            stepMm={0.05}
            onMm={(value) => setTipMm(String(Number(value.toFixed(3))))}
          />
          <LengthControl
            label="Face width"
            mm={face}
            minMm={3}
            maxMm={24}
            stepMm={0.5}
            onMm={(value) => setFaceMm(String(Number(value.toFixed(2))))}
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
          <LengthControl
            label="Bore clearance"
            mm={clearance}
            minMm={0}
            maxMm={0.3}
            stepMm={0.01}
            onMm={setClearanceMm}
          />
        </div>
      </aside>

      <main className="relative min-h-[440px] bg-canvas lg:min-h-0">
        <GearViewport
          parts={model.parts}
          shafts={model.shafts}
          face={face}
          wireframe={wireframe}
          showPitch={showPitch}
          resetNonce={resetNonce}
          spinRpm={spinRpm(rpm, playing)}
        />
        <div className="pointer-events-none absolute top-4 left-4 font-mono text-[13px] text-primary">{caption}</div>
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
        <MotionBar rpm={rpm} ratio={read.ratio} playing={playing} onPlaying={setPlaying} />
      </main>

      <aside className="glass m-3 min-h-0 overflow-y-auto p-4">
        <div className="space-y-5">
          <SpeedReadout ratioLabel={read.label} ratio={read.ratio} rpm={rpm} onRpm={setRpm} />
          {read.note ? <p className="border-l-2 border-accent px-2 text-[13px] text-primary">{read.note}</p> : null}
          <div className="grid grid-cols-2 gap-x-5">
            {read.lines.map(([label, value, unit]) => (
              <Stat key={label} label={label} value={value} unit={unit} />
            ))}
          </div>
          <GearExportBar
            choices={
              tool === "spur"
                ? [
                    { id: "a", label: "Gear 1" },
                    { id: "b", label: "Gear 2" },
                  ]
                : [
                    { id: "sun", label: "Sun" },
                    { id: "planet", label: "Planet" },
                    { id: "ring", label: "Ring" },
                  ]
            }
            choice={
              (tool === "spur" ? ["a", "b"] : ["sun", "planet", "ring"]).includes(member)
                ? member
                : tool === "spur"
                  ? "a"
                  : "sun"
            }
            onChoice={setMember}
            busy={exporter.busy}
            note={exporter.note}
            onSave={(format) => void exporter.save(format, currentFile())}
            onDxf={() => downloadGearDxf(currentFile())}
            onText={() => downloadText(currentSheet(), `pitchline-${tool}-formulas.txt`)}
          />
          <details className="group">
            <summary className="cursor-pointer text-[13px] text-primary">Formulas</summary>
            <div className="mt-2 space-y-2">
              {read.formulas.map((tex) => (
                <Formula key={tex} display tex={tex} />
              ))}
            </div>
          </details>
        </div>
      </aside>
    </div>
  );
}

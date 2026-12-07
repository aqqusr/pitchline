"use client";

import { Grid, Line, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { circlePoints } from "@/lib/cad-math/belt";
import { externalToothProfile, internalToothProfile } from "@/lib/cad-math/generators";
import { extrudeSolid } from "@/lib/cad-math/mesh";
import { boreOutline } from "@/lib/cad-math/profile";
import type { BoreId, MeshData, Vec2 } from "@/lib/cad-math/types";

export type SpurBody = {
  kind: "spur";
  module: number;
  teeth: number;
  x: number;
  y: number;
  z: number;
  rotation: number;
  color: string;
  bore: number;
  pressureDeg?: number;
  tipRadiusMm?: number;
  boreId?: BoreId;
  clearanceMm?: number;
};

export type RingBody = {
  kind: "ring";
  module: number;
  teeth: number;
  outside: number;
  z: number;
  rotation: number;
  color: string;
  pressureDeg?: number;
  tipRadiusMm?: number;
};

export type GearPart = SpurBody | RingBody;

export type GearShaft = {
  x: number;
  y: number;
  z0: number;
  z1: number;
};

function useGeometry(mesh: MeshData) {
  const geometry = useMemo(() => {
    const next = new THREE.BufferGeometry();
    if (mesh.positions.length === 0) return next;
    next.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    next.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    next.computeVertexNormals();
    return next;
  }, [mesh]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

function samplesFor(teeth: number) {
  if (teeth > 70) return 2;
  if (teeth > 36) return 3;
  return 4;
}

function shaftLoop(boreId: BoreId | undefined, clearance: number, root: number, fallback: number): Vec2[] | null {
  if (boreId) {
    const outline = boreOutline(boreId, clearance, 32);
    const reach = outline.reduce((max, point) => Math.max(max, Math.hypot(point.x, point.y)), 0);
    return reach > 0.2 && reach < root - 0.4 ? outline : null;
  }
  return fallback > 0.4 && fallback < root - 0.5 ? circlePoints(fallback, 28) : null;
}

function spurMesh(part: SpurBody, face: number): MeshData {
  const options = { pressureDeg: part.pressureDeg, tipRadiusMm: part.tipRadiusMm };
  const profile = externalToothProfile(part.module, part.teeth, samplesFor(part.teeth), options);
  const root = Math.max(part.module * 0.35, (part.module * part.teeth) / 2 - 1.25 * part.module);
  return extrudeSolid(profile, shaftLoop(part.boreId, part.clearanceMm ?? 0.1, root, part.bore), 0, face);
}

function ringMesh(part: RingBody, face: number): MeshData {
  const options = { pressureDeg: part.pressureDeg, tipRadiusMm: part.tipRadiusMm };
  const inner = internalToothProfile(part.module, part.teeth, samplesFor(part.teeth), options);
  const outer = circlePoints(Math.max(part.outside, (part.module * part.teeth) / 2 + part.module * 2), 72);
  return extrudeSolid(outer, inner, 0, face);
}

function PitchCircle({ radius, z, color }: { radius: number; z: number; color: string }) {
  const points = useMemo(() => {
    const ring: [number, number, number][] = [];
    for (let index = 0; index <= 96; index += 1) {
      const angle = (index / 96) * Math.PI * 2;
      ring.push([radius * Math.cos(angle), radius * Math.sin(angle), z]);
    }
    return ring;
  }, [radius, z]);
  return <Line points={points} color={color} lineWidth={1} />;
}

function SpurGear({
  part,
  face,
  wireframe,
  showPitch,
}: {
  part: SpurBody;
  face: number;
  wireframe: boolean;
  showPitch: boolean;
}) {
  const mesh = useMemo(() => spurMesh(part, face), [part, face]);
  const geometry = useGeometry(mesh);
  return (
    <group position={[part.x, part.y, part.z]} rotation={[0, 0, part.rotation]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={part.color}
          metalness={0.22}
          roughness={0.58}
          flatShading
          wireframe={wireframe}
        />
      </mesh>
      {showPitch ? (
        <PitchCircle radius={(part.module * part.teeth) / 2} z={face + 0.35} color={part.color} />
      ) : null}
    </group>
  );
}

function RingGear({
  part,
  face,
  wireframe,
  showPitch,
}: {
  part: RingBody;
  face: number;
  wireframe: boolean;
  showPitch: boolean;
}) {
  const mesh = useMemo(() => ringMesh(part, face), [part, face]);
  const geometry = useGeometry(mesh);
  return (
    <group position={[0, 0, part.z]} rotation={[0, 0, part.rotation]}>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={part.color}
          metalness={0.34}
          roughness={0.52}
          flatShading
          wireframe={wireframe}
        />
      </mesh>
      {showPitch ? (
        <PitchCircle radius={(part.module * part.teeth) / 2} z={face + 0.35} color={part.color} />
      ) : null}
    </group>
  );
}

export function GearViewport({
  parts,
  shafts,
  face,
  wireframe,
  showPitch,
  resetNonce,
}: {
  parts: GearPart[];
  shafts: GearShaft[];
  face: number;
  wireframe: boolean;
  showPitch: boolean;
  resetNonce: number;
}) {
  const layout = useMemo(() => {
    const spurs = parts.filter((part): part is SpurBody => part.kind === "spur");
    const ox = spurs.length === 0 ? 0 : spurs.reduce((sum, part) => sum + part.x, 0) / spurs.length;
    const oy = spurs.length === 0 ? 0 : spurs.reduce((sum, part) => sum + part.y, 0) / spurs.length;
    let reach = 40;
    for (const part of parts) {
      if (part.kind === "ring") {
        reach = Math.max(reach, part.outside + 12);
        continue;
      }
      const tip = (part.module * (part.teeth + 2)) / 2;
      reach = Math.max(reach, Math.hypot(part.x - ox, part.y - oy) + tip + 16);
    }
    return { ox, oy, reach };
  }, [parts]);
  const distance = Math.max(layout.reach * 2.35, 120);
  const focusZ = face / 2 + 0.2;

  return (
    <Canvas
      key={resetNonce}
      camera={{
        fov: 42,
        near: 0.1,
        far: 8000,
        position: [0, focusZ + distance * 0.34, distance * 0.92],
      }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#09090b"]} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={["#E8E0D4", "#141416", 0.55]} />
      <directionalLight position={[120, 180, 80]} intensity={1.7} color="#F3EEE6" />
      <directionalLight position={[-140, 40, -60]} intensity={0.28} color="#C8BBA8" />
      <Grid
        args={[1000, 1000]}
        cellSize={10}
        cellThickness={0.45}
        cellColor="#222225"
        sectionSize={50}
        sectionThickness={0.8}
        sectionColor="#3A342E"
        fadeDistance={900}
        infiniteGrid
      />
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <group position={[-layout.ox, -layout.oy, 0]}>
        {parts.map((part, index) =>
          part.kind === "spur" ? (
            <SpurGear key={`spur-${index}`} part={part} face={face} wireframe={wireframe} showPitch={showPitch} />
          ) : (
            <RingGear key={`ring-${index}`} part={part} face={face} wireframe={wireframe} showPitch={showPitch} />
          ),
        )}
        {shafts.map((shaft, index) => (
          <mesh
            key={`shaft-${index}`}
            position={[shaft.x, shaft.y, (shaft.z0 + shaft.z1) / 2]}
            rotation={[Math.PI / 2, 0, 0]}
          >
            <cylinderGeometry args={[1.5, 1.5, Math.max(0.6, shaft.z1 - shaft.z0), 16]} />
            <meshStandardMaterial color="#8C8880" metalness={0.55} roughness={0.38} />
          </mesh>
        ))}
        </group>
      </group>
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} target={[0, focusZ, 0]} />
    </Canvas>
  );
}

export type SolidBody = {
  mesh: MeshData;
  color: string;
  pitchRadius?: number;
  x?: number;
  y?: number;
};

function SolidBodyMesh({ body, face, wireframe, showPitch }: { body: SolidBody; face: number; wireframe: boolean; showPitch: boolean }) {
  const geometry = useGeometry(body.mesh);
  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial color={body.color} metalness={0.22} roughness={0.58} flatShading wireframe={wireframe} />
      </mesh>
      {showPitch && body.pitchRadius ? (
        <group position={[body.x ?? 0, body.y ?? 0, 0]}>
          <PitchCircle radius={body.pitchRadius} z={face / 2 + 0.35} color={body.color} />
        </group>
      ) : null}
    </group>
  );
}

export function SolidViewport({
  mesh,
  bodies,
  pitchRadius,
  face,
  wireframe,
  showPitch,
  resetNonce,
}: {
  mesh?: MeshData;
  bodies?: SolidBody[];
  pitchRadius: number;
  face: number;
  wireframe: boolean;
  showPitch: boolean;
  resetNonce: number;
}) {
  const list = bodies ?? (mesh ? [{ mesh, color: "#C8BBA8", pitchRadius }] : []);
  const frame = useMemo(() => {
    let reach = 40;
    for (const body of list) {
      const positions = body.mesh.positions;
      for (let index = 0; index < positions.length; index += 3) {
        reach = Math.max(reach, Math.hypot(positions[index], positions[index + 1]) + 12);
      }
    }
    return reach;
  }, [list]);
  const distance = Math.max(frame * 2.15, 120);
  const focusZ = 0.2;
  return (
    <Canvas
      key={resetNonce}
      camera={{
        fov: 42,
        near: 0.1,
        far: 8000,
        position: [0, focusZ + distance * 0.42, distance * 0.86],
      }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#09090b"]} />
      <ambientLight intensity={0.72} />
      <hemisphereLight args={["#E8E0D4", "#141416", 0.55]} />
      <directionalLight position={[120, 180, 80]} intensity={1.7} color="#F3EEE6" />
      <directionalLight position={[-140, 40, -60]} intensity={0.28} color="#C8BBA8" />
      <Grid
        args={[1000, 1000]}
        cellSize={10}
        cellThickness={0.45}
        cellColor="#222225"
        sectionSize={50}
        sectionThickness={0.8}
        sectionColor="#3A342E"
        fadeDistance={900}
        infiniteGrid
      />
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        {list.map((body, index) => (
          <SolidBodyMesh key={index} body={body} face={face} wireframe={wireframe} showPitch={showPitch} />
        ))}
      </group>
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} target={[0, focusZ, 0]} />
    </Canvas>
  );
}

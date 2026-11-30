"use client";

import { Grid, Line, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { buildBeltMesh, buildPulleyMesh } from "@/lib/cad-math/mesh";
import type { PitchStandard, PulleyConfig, PulleyGeometry } from "@/lib/cad-math/types";

function useGeometry(positions: Float32Array, indices: Uint32Array) {
  const geometry = useMemo(() => {
    const next = new THREE.BufferGeometry();
    if (positions.length === 0) return next;
    next.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    next.setIndex(new THREE.BufferAttribute(indices, 1));
    next.computeVertexNormals();
    return next;
  }, [positions, indices]);

  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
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

function PulleyBody({
  config,
  standard,
  geometry,
  x,
  color,
  wireframe,
  showPitch,
}: {
  config: PulleyConfig;
  standard: PitchStandard;
  geometry: PulleyGeometry;
  x: number;
  color: string;
  wireframe: boolean;
  showPitch: boolean;
}) {
  const built = useMemo(
    () => buildPulleyMesh(config, standard, "preview"),
    [config, standard],
  );
  const mesh = useGeometry(built.mesh.positions, built.mesh.indices);
  const top =
    config.faceWidthMm +
    (config.flange === "none" ? 0 : config.flangeThicknessMm) +
    0.35;

  return (
    <group position={[x, 0, 0]}>
      <mesh geometry={mesh}>
        <meshStandardMaterial
          color={color}
          metalness={0.42}
          roughness={0.46}
          flatShading
          wireframe={wireframe}
        />
      </mesh>
      {showPitch ? <PitchCircle radius={geometry.pitchRadiusMm} z={top} color={color} /> : null}
    </group>
  );
}

function BeltBody({
  standard,
  z1,
  z2,
  centerMm,
  teeth,
  z0,
  width,
  wireframe,
}: {
  standard: PitchStandard;
  z1: number;
  z2: number;
  centerMm: number;
  teeth: number;
  z0: number;
  width: number;
  wireframe: boolean;
}) {
  const built = useMemo(
    () => buildBeltMesh(standard, z1, z2, centerMm, teeth, z0, width, "preview"),
    [standard, z1, z2, centerMm, teeth, z0, width],
  );
  const geometry = useGeometry(built.positions, built.indices);
  if (built.positions.length === 0) return null;
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        color="#A89B8C"
        roughness={0.82}
        metalness={0.04}
        flatShading
        wireframe={wireframe}
        polygonOffset
        polygonOffsetFactor={1}
        polygonOffsetUnits={1}
      />
    </mesh>
  );
}

export function PulleyViewport({
  standard,
  pulley1,
  pulley2,
  geometry1,
  geometry2,
  centerMm,
  valid,
  wireframe,
  showPitch,
  resetNonce,
  beltTeeth,
  beltWidthMm,
}: {
  standard: PitchStandard;
  pulley1: PulleyConfig;
  pulley2: PulleyConfig;
  geometry1: PulleyGeometry;
  geometry2: PulleyGeometry;
  centerMm: number;
  valid: boolean;
  wireframe: boolean;
  showPitch: boolean;
  resetNonce: number;
  beltTeeth: number;
  beltWidthMm: number;
}) {
  const span = valid
    ? centerMm + geometry1.outsideRadiusMm + geometry2.outsideRadiusMm + 30
    : 180;
  const beltZ = (pulley1.faceWidthMm - beltWidthMm) / 2;
  const lift =
    (pulley1.flange === "double" || pulley2.flange === "double"
      ? Math.max(pulley1.flangeThicknessMm, pulley2.flangeThicknessMm)
      : 0) + 0.2;
  const focusZ = lift + pulley1.faceWidthMm / 2;

  const distance = Math.max(span * 1.15, 140);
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
      <ambientLight intensity={0.38} />
      <hemisphereLight args={["#E8E0D4", "#141416", 0.32]} />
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
      <group rotation={[-Math.PI / 2, 0, 0]} position={[0, lift, 0]}>
        {valid ? (
          <>
            <PulleyBody
              config={pulley1}
              standard={standard}
              geometry={geometry1}
              x={-centerMm / 2}
              color="#C8BBA8"
              wireframe={wireframe}
              showPitch={showPitch}
            />
            <PulleyBody
              config={pulley2}
              standard={standard}
              geometry={geometry2}
              x={centerMm / 2}
              color="#7A1D2E"
              wireframe={wireframe}
              showPitch={showPitch}
            />
            <BeltBody
              standard={standard}
              z1={pulley1.teeth}
              z2={pulley2.teeth}
              centerMm={centerMm}
              teeth={beltTeeth}
              z0={beltZ}
              width={beltWidthMm}
              wireframe={wireframe}
            />
          </>
        ) : null}
      </group>
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        target={[0, focusZ, 0]}
      />
    </Canvas>
  );
}

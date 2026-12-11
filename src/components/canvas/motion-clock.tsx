"use client";

import { useFrame } from "@react-three/fiber";
import { createContext, useContext, useRef, type RefObject } from "react";

const MotionContext = createContext<RefObject<number> | null>(null);

/** Driver angle in radians. Members scale it by their ratio so the mesh stays timed. */
export function MotionClock({ rpm, children }: { rpm: number; children: React.ReactNode }) {
  const angle = useRef(0);
  useFrame((_, delta) => {
    if (!(rpm > 0)) return;
    angle.current += (rpm * Math.PI * 2 * Math.min(delta, 0.05)) / 60;
  });
  return <MotionContext.Provider value={angle}>{children}</MotionContext.Provider>;
}

export function useMotionAngle() {
  return useContext(MotionContext);
}

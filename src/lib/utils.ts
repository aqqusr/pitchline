import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMm(value: number, digits = 3): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatSignedMm(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  const abs = formatMm(Math.abs(value), digits);
  if (Math.abs(value) < 0.0005) return `0.${"0".repeat(digits)} mm`;
  return `${value > 0 ? "+" : "−"}${abs} mm`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

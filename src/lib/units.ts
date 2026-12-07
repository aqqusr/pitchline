export type Unit = "mm" | "cm" | "in";

const PER_MM: Record<Unit, number> = {
  mm: 1,
  cm: 0.1,
  in: 1 / 25.4,
};

export function fromMm(mm: number, unit: Unit): number {
  return mm * PER_MM[unit];
}

export function toMm(value: number, unit: Unit): number {
  return value / PER_MM[unit];
}

export function lengthDigits(unit: Unit): number {
  if (unit === "in") return 4;
  if (unit === "cm") return 3;
  return 2;
}

export function formatLength(mm: number, unit: Unit, digits = lengthDigits(unit)): string {
  if (!Number.isFinite(mm)) return "—";
  return fromMm(mm, unit).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: false,
  });
}

export function formatSignedLength(mm: number, unit: Unit): string {
  if (!Number.isFinite(mm)) return "—";
  const text = formatLength(Math.abs(mm), unit);
  if (mm > 0) return `+${text}`;
  if (mm < 0) return `−${text}`;
  return text;
}

export function unitStep(stepMm: number, unit: Unit): number {
  const step = fromMm(stepMm, unit);
  if (unit === "in") return Math.max(0.0001, Number(step.toFixed(4)));
  if (unit === "cm") return Math.max(0.001, Number(step.toFixed(3)));
  return stepMm;
}

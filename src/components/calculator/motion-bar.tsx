"use client";

import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";

export function spinRpm(rpm: string, playing: boolean) {
  const input = Number(rpm);
  if (!playing || rpm.trim() === "" || !Number.isFinite(input) || input <= 0) return 0;
  return input;
}

function rpmText(value: number) {
  const abs = Math.abs(value);
  const body = abs >= 100 ? abs.toFixed(0) : abs.toFixed(1);
  return value < 0 ? `−${body}` : body;
}

export function MotionBar({
  rpm,
  ratio,
  playing,
  onPlaying,
}: {
  rpm: string;
  ratio: number;
  playing: boolean;
  onPlaying: (playing: boolean) => void;
}) {
  const input = Number(rpm);
  const ready = rpm.trim() !== "" && Number.isFinite(input) && input > 0 && Number.isFinite(ratio) && ratio !== 0;
  const output = ready ? input / ratio : null;
  return (
    <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 border border-line bg-surface px-2 py-1">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={playing ? "Pause" : "Run"}
        onClick={() => onPlaying(!playing)}
      >
        {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </Button>
      <span className="font-mono text-[12px] text-primary">
        {output == null ? "Input rpm" : `${rpmText(input)} → ${rpmText(output)} rpm`}
      </span>
    </div>
  );
}

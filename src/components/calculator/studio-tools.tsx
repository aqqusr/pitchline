"use client";

import { cn } from "@/lib/utils";

export type StudioTool = "pulleys" | "spur" | "planetary" | "herringbone";

const GEARS: Array<{ id: Exclude<StudioTool, "pulleys">; label: string }> = [
  { id: "spur", label: "Spur" },
  { id: "planetary", label: "Planetary" },
  { id: "herringbone", label: "Double helical" },
];

export function StudioTools({
  tool,
  onTool,
}: {
  tool: StudioTool;
  onTool: (tool: StudioTool) => void;
}) {
  const inGears = tool !== "pulleys";
  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-2 gap-px border border-line bg-line" role="tablist" aria-label="Studio">
        <button
          type="button"
          role="tab"
          aria-selected={!inGears}
          onClick={() => onTool("pulleys")}
          className={cn(
            "bg-canvas px-2 py-2 text-left text-[13px]",
            !inGears ? "bg-accent text-[#EAE4D9]" : "text-muted-foreground hover:text-primary",
          )}
        >
          Pulleys
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={inGears}
          onClick={() => {
            if (!inGears) onTool("spur");
          }}
          className={cn(
            "bg-canvas px-2 py-2 text-left text-[13px]",
            inGears ? "bg-accent text-[#EAE4D9]" : "text-muted-foreground hover:text-primary",
          )}
        >
          Gears
        </button>
      </div>
      {inGears ? (
        <div className="grid grid-cols-3 gap-px border border-line bg-line" role="tablist" aria-label="Gears">
          {GEARS.map((item) => {
            const active = item.id === tool;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTool(item.id)}
                className={cn(
                  "px-2 py-1.5 text-left text-[12px]",
                  active ? "bg-surface text-primary" : "bg-canvas text-muted-foreground hover:text-primary",
                )}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

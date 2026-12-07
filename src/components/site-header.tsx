"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { useDevice } from "@/components/device-memory";
import { cn } from "@/lib/utils";
import type { Unit } from "@/lib/units";

const NAV = [
  { href: "/", label: "Studio", on: (path: string) => path === "/" },
];

const LEGAL = [
  { href: "/license", label: "License" },
  { href: "/terms", label: "Terms" },
];

const spring = { type: "spring" as const, stiffness: 440, damping: 36 };

const UNITS: Unit[] = ["mm", "cm", "in"];

export function SiteHeader() {
  const path = usePathname();
  const reduce = useReducedMotion();
  const { unit, setUnit, historyOpen, setHistoryOpen, history, hydrated, user, setAuthMode, signOut } = useDevice();
  return (
    <header className="z-20 flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur-md">
      <div className="flex items-baseline gap-4">
        <Link href="/" className="font-mono text-[11px] tracking-[0.28em] text-primary">
          PITCHLINE
        </Link>
        {NAV.map((item) => {
          const active = item.on(path);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative text-[15px]",
                active ? "text-primary" : "text-muted-foreground hover:text-primary",
              )}
            >
              {item.label}
              {active ? (
                reduce ? (
                  <span className="absolute -bottom-1.5 left-0 right-0 h-px bg-primary" />
                ) : (
                  <motion.span
                    layoutId="pitchline-nav"
                    className="absolute -bottom-1.5 left-0 right-0 h-px bg-primary"
                    transition={spring}
                  />
                )
              ) : null}
            </Link>
          );
        })}
      </div>
      <div className="flex items-center gap-3">
        <div className="flex border border-line" role="group" aria-label="Units">
          {UNITS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={unit === item}
              onClick={() => setUnit(item)}
              className={cn(
                "h-7 px-2 font-mono text-[12px]",
                unit === item ? "bg-accent text-[#EAE4D9]" : "text-muted-foreground hover:text-primary",
              )}
            >
              {item}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={historyOpen}
          onClick={() => setHistoryOpen(!historyOpen)}
          className={cn("text-[13px]", historyOpen ? "text-primary" : "text-muted-foreground hover:text-primary")}
        >
          History{hydrated && history.length > 0 ? ` ${history.length}` : ""}
        </button>
        {user ? (
          <>
            <span className="font-mono text-[12px] text-primary">{user}</span>
            <button type="button" onClick={() => void signOut()} className="text-[13px] text-muted-foreground hover:text-primary">
              Log out
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setAuthMode("login")} className="text-[13px] text-muted-foreground hover:text-primary">
              Log in
            </button>
            <button type="button" onClick={() => setAuthMode("register")} className="text-[13px] text-primary">
              Register
            </button>
          </>
        )}
        <nav className="flex items-center gap-3" aria-label="Legal">
        {LEGAL.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "text-[13px]",
              path === item.href ? "text-primary" : "text-muted-foreground hover:text-primary",
            )}
          >
            {item.label}
          </Link>
        ))}
        </nav>
      </div>
    </header>
  );
}

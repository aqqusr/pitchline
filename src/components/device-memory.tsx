"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DraftNumber } from "@/components/calculator/draft-number";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { formatLength, fromMm, lengthDigits, toMm, unitStep, type Unit } from "@/lib/units";

const KEY = "pitchline-device-v1";

export type HistoryFact = {
  label: string;
  mm?: number;
  text?: string;
};

export type HistoryEntry = {
  id: string;
  at: number;
  tool: string;
  title: string;
  facts: HistoryFact[];
  note: string;
};

type Store = {
  unit: Unit;
  history: HistoryEntry[];
};

type AuthMode = "login" | "register";

type Device = {
  unit: Unit;
  setUnit: (unit: Unit) => void;
  history: HistoryEntry[];
  hydrated: boolean;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  record: (entry: { tool: string; title: string; facts: HistoryFact[] }) => void;
  setNote: (id: string, note: string) => void;
  removeEntry: (id: string) => void;
  user: string | null;
  authMode: AuthMode | null;
  setAuthMode: (mode: AuthMode | null) => void;
  signIn: (mode: AuthMode, username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const DeviceContext = createContext<Device | null>(null);

function emptyStore(): Store {
  return { unit: "mm", history: [] };
}

function readStore(): Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<Store>;
    const unit = parsed.unit === "cm" || parsed.unit === "in" || parsed.unit === "mm" ? parsed.unit : "mm";
    const history = Array.isArray(parsed.history)
      ? parsed.history
          .filter((entry) => entry && typeof entry.id === "string" && typeof entry.title === "string")
          .slice(0, 40)
      : [];
    return { unit, history };
  } catch {
    return emptyStore();
  }
}

function signature(entry: { tool: string; title: string; facts: HistoryFact[] }) {
  return `${entry.tool}|${entry.title}|${entry.facts
    .map((fact) => `${fact.label}:${fact.mm ?? ""}:${fact.text ?? ""}`)
    .join("|")}`;
}

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [unit, setUnitState] = useState<Unit>("mm");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [remoteReady, setRemoteReady] = useState(false);
  const userRef = useRef<string | null>(null);
  userRef.current = user;

  useEffect(() => {
    const stored = readStore();
    setUnitState(stored.unit);
    setHistory(stored.history);
    setHydrated(true);
    let cancel = false;
    const pull = async () => {
      try {
        const session = (await fetch("/api/auth/session").then((response) => response.json())) as { username?: string | null };
        if (cancel || !session.username) return;
        const saved = (await fetch("/api/history").then((response) => response.json())) as { history?: HistoryEntry[] };
        if (cancel) return;
        setUser(session.username);
        if (Array.isArray(saved.history) && saved.history.length > 0) setHistory(saved.history);
      } catch {
        /* keep the device copy */
      } finally {
        if (!cancel) setRemoteReady(true);
      }
    };
    void pull();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== KEY || userRef.current) return;
      const next = readStore();
      setUnitState(next.unit);
      setHistory(next.history);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancel = true;
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(KEY, JSON.stringify({ unit, history }));
  }, [unit, history, hydrated]);

  useEffect(() => {
    if (!hydrated || !remoteReady || !user) return;
    const timer = window.setTimeout(() => {
      void fetch("/api/history", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ history }),
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [history, user, hydrated, remoteReady]);

  const setUnit = useCallback((next: Unit) => setUnitState(next), []);

  const record = useCallback((entry: { tool: string; title: string; facts: HistoryFact[] }) => {
    setHistory((current) => {
      if (current[0] && signature(current[0]) === signature(entry)) return current;
      const next: HistoryEntry = {
        id: crypto.randomUUID(),
        at: Date.now(),
        tool: entry.tool,
        title: entry.title,
        facts: entry.facts,
        note: "",
      };
      return [next, ...current].slice(0, 40);
    });
  }, []);

  const setNote = useCallback((id: string, note: string) => {
    setHistory((current) => current.map((entry) => (entry.id === id ? { ...entry, note } : entry)));
  }, []);

  const removeEntry = useCallback((id: string) => {
    setHistory((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const signIn = useCallback(async (mode: AuthMode, username: string, password: string) => {
    const response = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const body = (await response.json()) as { username?: string; history?: HistoryEntry[]; error?: string };
    if (!response.ok || !body.username) throw new Error(body.error || "Could not sign in.");
    setUser(body.username);
    if (mode === "login" && Array.isArray(body.history) && body.history.length > 0) setHistory(body.history);
    setRemoteReady(true);
    setAuthMode(null);
  }, []);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      unit,
      setUnit,
      history,
      hydrated,
      historyOpen,
      setHistoryOpen,
      record,
      setNote,
      removeEntry,
      user,
      authMode,
      setAuthMode,
      signIn,
      signOut,
    }),
    [unit, setUnit, history, hydrated, historyOpen, record, setNote, removeEntry, user, authMode, signIn, signOut],
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice() {
  const value = useContext(DeviceContext);
  if (!value) throw new Error("Device memory is unavailable");
  return value;
}

export function useRecordHistory(tool: string, title: string, facts: HistoryFact[]) {
  const { record } = useDevice();
  const factsRef = useRef(facts);
  factsRef.current = facts;
  const key = signature({ tool, title, facts });
  useEffect(() => {
    if (!tool) return;
    const timer = window.setTimeout(() => record({ tool, title, facts: factsRef.current }), 700);
    return () => window.clearTimeout(timer);
  }, [key, record, tool, title]);
}

export function LengthControl({
  label,
  mm,
  minMm,
  maxMm,
  stepMm = 0.1,
  onMm,
  sliderMinMm,
  sliderMaxMm,
  sliderStepMm,
}: {
  label: string;
  mm: number;
  minMm: number;
  maxMm: number;
  stepMm?: number;
  onMm: (mm: number) => void;
  sliderMinMm?: number;
  sliderMaxMm?: number;
  sliderStepMm?: number;
}) {
  const { unit } = useDevice();
  const digits = lengthDigits(unit);
  const shown = Number(fromMm(Number.isFinite(mm) ? mm : minMm, unit).toFixed(digits));
  const low = sliderMinMm ?? minMm;
  const high = sliderMaxMm ?? maxMm;
  const sliderValue = Math.min(fromMm(high, unit), Math.max(fromMm(low, unit), shown));
  return (
    <label className="block space-y-1.5">
      <Label>{label}</Label>
      <DraftNumber
        key={unit}
        min={fromMm(minMm, unit)}
        max={fromMm(maxMm, unit)}
        step={unitStep(stepMm, unit)}
        value={shown}
        onCommit={(next) => onMm(toMm(next, unit))}
      />
      <Slider
        min={fromMm(low, unit)}
        max={fromMm(high, unit)}
        step={unitStep(sliderStepMm ?? stepMm, unit)}
        value={[sliderValue]}
        onValueChange={([next]) => onMm(toMm(next, unit))}
      />
    </label>
  );
}

export function useLength() {
  const { unit } = useDevice();
  return {
    unit,
    len: (mm: number, digits?: number) => formatLength(mm, unit, digits),
  };
}

export function HistoryPanel() {
  const { historyOpen, setHistoryOpen, history, setNote, removeEntry, unit } = useDevice();
  if (!historyOpen) return null;
  return (
    <aside className="fixed top-11 right-0 bottom-0 z-30 flex w-[min(100%,320px)] flex-col border-l border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-3 py-2">
        <div className="text-[13px] text-primary">On this device</div>
        <button type="button" className="text-[12px] text-muted-foreground" onClick={() => setHistoryOpen(false)}>
          Close
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {history.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Setups you use show up here. Notes stay in this browser.</p>
        ) : (
          <ul className="space-y-3">
            {history.map((entry) => (
              <li key={entry.id} className="border border-line p-2">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-[13px] text-primary">{entry.title}</div>
                  <button type="button" className="text-[11px] text-muted-foreground" onClick={() => removeEntry(entry.id)}>
                    Remove
                  </button>
                </div>
                <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {new Date(entry.at).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
                <ul className="mt-2 space-y-0.5 font-mono text-[11px] text-primary">
                  {entry.facts.map((fact) => (
                    <li key={fact.label}>
                      {fact.label}{" "}
                      {fact.mm != null ? `${formatLength(fact.mm, unit)} ${unit}` : fact.text}
                    </li>
                  ))}
                </ul>
                <label className="mt-2 block">
                  <span className="text-[12px] text-muted-foreground">Note</span>
                  <textarea
                    value={entry.note}
                    onChange={(event) => setNote(entry.id, event.target.value)}
                    rows={2}
                    className="mt-1 w-full resize-y rounded-[2px] border border-line bg-canvas px-2 py-1 text-[13px] text-primary outline-none focus:border-accent"
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

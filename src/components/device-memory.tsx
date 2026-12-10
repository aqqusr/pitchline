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
  params?: Record<string, unknown>;
};

export type StudioId = "pulleys" | "spur" | "planetary" | "herringbone";

const STUDIO_IDS: StudioId[] = ["pulleys", "spur", "planetary", "herringbone"];

const STUDIO_FROM_LABEL: Record<string, StudioId> = {
  Pulleys: "pulleys",
  Spur: "spur",
  Planetary: "planetary",
  "Double helical": "herringbone",
};

export function studioOf(tool: string): StudioId | null {
  if ((STUDIO_IDS as string[]).includes(tool)) return tool as StudioId;
  return STUDIO_FROM_LABEL[tool] ?? null;
}

type Store = {
  unit: Unit;
  history: HistoryEntry[];
  drafts: Partial<Record<StudioId, Record<string, unknown>>>;
  active: Partial<Record<StudioId, string>>;
};

type AuthMode = "login" | "register";

type Device = {
  unit: Unit;
  setUnit: (unit: Unit) => void;
  history: HistoryEntry[];
  hydrated: boolean;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  draftFor: (tool: StudioId) => Record<string, unknown> | undefined;
  generationFor: (tool: StudioId) => number;
  saveDraft: (tool: StudioId, params: Record<string, unknown>) => void;
  commitSetup: (
    input: { tool: StudioId; title: string; facts: HistoryFact[]; params: Record<string, unknown> },
    preferredId: string | null,
  ) => string;
  activeId: (tool: StudioId) => string | null;
  restore: (id: string) => void;
  pendingTool: StudioId | null;
  clearPendingTool: () => void;
  setNote: (id: string, note: string) => void;
  removeEntry: (id: string) => void;
  user: string | null;
  authMode: AuthMode | null;
  setAuthMode: (mode: AuthMode | null) => void;
  signIn: (username: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const DeviceContext = createContext<Device | null>(null);

function emptyStore(): Store {
  return { unit: "mm", history: [], drafts: {}, active: {} };
}

function readParams(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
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
          .map((entry) => ({ ...entry, params: readParams(entry.params) }))
      : [];
    const drafts: Store["drafts"] = {};
    if (parsed.drafts && typeof parsed.drafts === "object") {
      for (const id of STUDIO_IDS) {
        const params = readParams(parsed.drafts[id]);
        if (params) drafts[id] = params;
      }
    }
    const active: Store["active"] = {};
    if (parsed.active && typeof parsed.active === "object") {
      for (const id of STUDIO_IDS) {
        const value = parsed.active[id];
        if (typeof value === "string") active[id] = value;
      }
    }
    return { unit, history, drafts, active };
  } catch {
    return emptyStore();
  }
}

function sameSetup(
  prev: HistoryEntry,
  input: { tool: string; title: string; facts: HistoryFact[]; params: Record<string, unknown> },
) {
  return (
    prev.tool === input.tool &&
    prev.title === input.title &&
    JSON.stringify(prev.facts) === JSON.stringify(input.facts) &&
    JSON.stringify(prev.params) === JSON.stringify(input.params)
  );
}

function keepActive(active: Store["active"], history: HistoryEntry[]) {
  const ids = new Set(history.map((entry) => entry.id));
  const next: Store["active"] = {};
  for (const id of STUDIO_IDS) {
    const value = active[id];
    if (value && ids.has(value)) next[id] = value;
  }
  return next;
}

export function DeviceProvider({ children }: { children: React.ReactNode }) {
  const [unit, setUnitState] = useState<Unit>("mm");
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [drafts, setDrafts] = useState<Store["drafts"]>({});
  const [active, setActive] = useState<Store["active"]>({});
  const [generation, setGeneration] = useState<Partial<Record<StudioId, number>>>({});
  const [pendingTool, setPendingTool] = useState<StudioId | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [user, setUser] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [remoteReady, setRemoteReady] = useState(false);
  const userRef = useRef<string | null>(null);
  const activeRef = useRef<Store["active"]>({});
  const historyRef = useRef<HistoryEntry[]>([]);
  userRef.current = user;
  activeRef.current = active;
  historyRef.current = history;

  const applyRemoteHistory = useCallback((next: HistoryEntry[]) => {
    setHistory(next);
    setActive((current) => {
      const kept = keepActive(current, next);
      activeRef.current = kept;
      return kept;
    });
  }, []);

  useEffect(() => {
    const stored = readStore();
    setUnitState(stored.unit);
    setHistory(stored.history);
    setDrafts(stored.drafts);
    activeRef.current = stored.active;
    setActive(stored.active);
    setHydrated(true);
    let cancel = false;
    const pull = async () => {
      try {
        const session = (await fetch("/api/auth/session").then((response) => response.json())) as { username?: string | null };
        if (cancel || !session.username) return;
        const saved = (await fetch("/api/history").then((response) => response.json())) as { history?: HistoryEntry[] };
        if (cancel) return;
        setUser(session.username);
        if (Array.isArray(saved.history) && saved.history.length > 0) applyRemoteHistory(saved.history);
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
      setDrafts(next.drafts);
      activeRef.current = next.active;
      setActive(next.active);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancel = true;
      window.removeEventListener("storage", onStorage);
    };
  }, [applyRemoteHistory]);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(KEY, JSON.stringify({ unit, history, drafts, active }));
  }, [unit, history, drafts, active, hydrated]);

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

  const saveDraft = useCallback((tool: StudioId, params: Record<string, unknown>) => {
    setDrafts((current) => {
      if (JSON.stringify(current[tool]) === JSON.stringify(params)) return current;
      return { ...current, [tool]: params };
    });
  }, []);

  const commitSetup = useCallback(
    (
      input: { tool: StudioId; title: string; facts: HistoryFact[]; params: Record<string, unknown> },
      preferredId: string | null,
    ) => {
      const current = historyRef.current;
      const target = preferredId && current.some((entry) => entry.id === preferredId) ? preferredId : null;
      const remember = (id: string) => {
        if (activeRef.current[input.tool] === id) return;
        const next = { ...activeRef.current, [input.tool]: id };
        activeRef.current = next;
        setActive(next);
      };
      if (target) {
        const index = current.findIndex((entry) => entry.id === target);
        const prev = current[index];
        if (!sameSetup(prev, input)) {
          const next = current.slice();
          next[index] = {
            ...prev,
            at: Date.now(),
            tool: input.tool,
            title: input.title,
            facts: input.facts,
            params: input.params,
          };
          historyRef.current = next;
          setHistory(next);
        }
        remember(target);
        return target;
      }
      const createdId = crypto.randomUUID();
      const created: HistoryEntry = {
        id: createdId,
        at: Date.now(),
        tool: input.tool,
        title: input.title,
        facts: input.facts,
        params: input.params,
        note: "",
      };
      const next = [created, ...current].slice(0, 40);
      historyRef.current = next;
      setHistory(next);
      remember(createdId);
      return createdId;
    },
    [],
  );

  const setNote = useCallback((id: string, note: string) => {
    setHistory((current) => current.map((entry) => (entry.id === id ? { ...entry, note } : entry)));
  }, []);

  const removeEntry = useCallback((id: string) => {
    setHistory((current) => current.filter((entry) => entry.id !== id));
    const next = { ...activeRef.current };
    for (const tool of STUDIO_IDS) {
      if (next[tool] === id) delete next[tool];
    }
    activeRef.current = next;
    setActive(next);
  }, []);

  const restore = useCallback(
    (id: string) => {
      const entry = history.find((item) => item.id === id);
      const tool = entry ? studioOf(entry.tool) : null;
      if (!entry?.params || !tool) return;
      setDrafts((current) => ({ ...current, [tool]: entry.params as Record<string, unknown> }));
      const next = { ...activeRef.current, [tool]: entry.id };
      activeRef.current = next;
      setActive(next);
      setGeneration((current) => ({ ...current, [tool]: (current[tool] ?? 0) + 1 }));
      setPendingTool(tool);
      setHistoryOpen(false);
    },
    [history],
  );

  const clearPendingTool = useCallback(() => setPendingTool(null), []);
  const draftFor = useCallback((tool: StudioId) => drafts[tool], [drafts]);
  const generationFor = useCallback((tool: StudioId) => generation[tool] ?? 0, [generation]);
  const activeId = useCallback((tool: StudioId) => {
    const saved = activeRef.current[tool];
    if (saved && historyRef.current.some((entry) => entry.id === saved)) return saved;
    return historyRef.current.find((entry) => studioOf(entry.tool) === tool && entry.params)?.id ?? null;
  }, []);

  const signIn = useCallback(async (username: string, password: string) => {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const body = (await response.json()) as {
      username?: string;
      history?: HistoryEntry[];
      created?: boolean;
      error?: string;
    };
    if (!response.ok || !body.username) throw new Error(body.error || "Could not sign in.");
    setUser(body.username);
    if (!body.created && Array.isArray(body.history) && body.history.length > 0) applyRemoteHistory(body.history);
    setRemoteReady(true);
    setAuthMode(null);
  }, [applyRemoteHistory]);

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
      draftFor,
      generationFor,
      saveDraft,
      commitSetup,
      activeId,
      restore,
      pendingTool,
      clearPendingTool,
      setNote,
      removeEntry,
      user,
      authMode,
      setAuthMode,
      signIn,
      signOut,
    }),
    [
      unit,
      setUnit,
      history,
      hydrated,
      historyOpen,
      draftFor,
      generationFor,
      saveDraft,
      commitSetup,
      activeId,
      restore,
      pendingTool,
      clearPendingTool,
      setNote,
      removeEntry,
      user,
      authMode,
      signIn,
      signOut,
    ],
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice() {
  const value = useContext(DeviceContext);
  if (!value) throw new Error("Device memory is unavailable");
  return value;
}

export function useSetupHistory(
  tool: StudioId | "",
  title: string,
  facts: HistoryFact[],
  params: Record<string, unknown> | null,
  ready: boolean,
  adopt: number,
) {
  const { saveDraft, commitSetup, activeId } = useDevice();
  const baseline = useRef<string | null>(null);
  const adoptRef = useRef(adopt);
  const session = useRef<string | null>(null);
  const held = useRef<{
    tool: StudioId;
    title: string;
    facts: HistoryFact[];
    params: Record<string, unknown>;
    serial: string;
  } | null>(null);
  const serial = JSON.stringify({ title, facts, params });

  useEffect(() => {
    const flush = () => {
      const snapshot = held.current;
      if (!snapshot || baseline.current === snapshot.serial) return;
      session.current = commitSetup(
        { tool: snapshot.tool, title: snapshot.title, facts: snapshot.facts, params: snapshot.params },
        session.current,
      );
      baseline.current = snapshot.serial;
    };
    if (!ready || !tool || !params) {
      flush();
      return;
    }
    saveDraft(tool, params);
    if (held.current && held.current.tool !== tool) flush();
    const snapshot = { tool, title, facts, params, serial };
    const entering = baseline.current === null || held.current?.tool !== tool || adoptRef.current !== adopt;
    held.current = snapshot;
    if (entering) {
      baseline.current = serial;
      adoptRef.current = adopt;
      session.current = activeId(tool);
      return;
    }
    if (baseline.current === serial) {
      session.current = activeId(tool);
      return;
    }
    const timer = window.setTimeout(() => {
      session.current = commitSetup({ tool, title, facts, params }, session.current);
      baseline.current = serial;
    }, 700);
    return () => window.clearTimeout(timer);
  }, [ready, tool, adopt, serial, title, saveDraft, commitSetup, activeId]);

  useEffect(() => {
    return () => {
      const snapshot = held.current;
      if (!snapshot || baseline.current === snapshot.serial) return;
      commitSetup(
        { tool: snapshot.tool, title: snapshot.title, facts: snapshot.facts, params: snapshot.params },
        session.current,
      );
      baseline.current = snapshot.serial;
    };
  }, [commitSetup]);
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
  const { historyOpen, setHistoryOpen, history, setNote, removeEntry, restore, unit } = useDevice();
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
                  <div className="flex gap-2">
                    {entry.params && studioOf(entry.tool) ? (
                      <button type="button" className="text-[11px] text-primary" onClick={() => restore(entry.id)}>
                        Open
                      </button>
                    ) : null}
                    <button type="button" className="text-[11px] text-muted-foreground" onClick={() => removeEntry(entry.id)}>
                      Remove
                    </button>
                  </div>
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

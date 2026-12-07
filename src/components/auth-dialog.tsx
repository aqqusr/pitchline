"use client";

import { useEffect, useState } from "react";
import { useDevice } from "@/components/device-memory";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export function AuthDialog() {
  const { authMode, setAuthMode, signIn } = useDevice();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAuthMode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authMode, setAuthMode]);

  if (!authMode) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(authMode, username.trim(), password);
      setPassword("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4" onMouseDown={() => setAuthMode(null)}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="glass w-full max-w-sm p-4"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="auth-title" className="font-mono text-[11px] tracking-[0.22em] text-primary">
          ACCOUNT
        </h2>
        <p className="mt-2 text-[13px] text-muted-foreground">History on this account stays on the server.</p>
        <div className="mt-4 grid grid-cols-2 gap-px border border-line bg-line">
          {(["login", "register"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setAuthMode(mode);
                setError(null);
              }}
              className={cn(
                "bg-canvas px-2 py-2 text-[13px]",
                authMode === mode ? "bg-accent text-[#EAE4D9]" : "text-muted-foreground hover:text-primary",
              )}
            >
              {mode === "login" ? "Log in" : "Register"}
            </button>
          ))}
        </div>
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <label className="block space-y-1.5">
            <Label>Username</Label>
            <Input value={username} autoComplete="username" onChange={(event) => setUsername(event.target.value)} />
          </label>
          <label className="block space-y-1.5">
            <Label>Password</Label>
            <Input
              type="password"
              value={password}
              autoComplete={authMode === "register" ? "new-password" : "current-password"}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error ? (
            <p role="alert" className="border-l-2 border-accent px-2 text-[13px] text-primary">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {authMode === "register" ? "Register" : "Log in"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setAuthMode(null)}>
              Close
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { AuthDialog } from "@/components/auth-dialog";
import { DeviceProvider, HistoryPanel } from "@/components/device-memory";

export function DeviceShell({ children }: { children: React.ReactNode }) {
  return (
    <DeviceProvider>
      {children}
      <HistoryPanel />
      <AuthDialog />
    </DeviceProvider>
  );
}

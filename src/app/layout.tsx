import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DeviceShell } from "@/components/device-shell";
import { SiteHeader } from "@/components/site-header";
import "katex/dist/katex.min.css";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pitchline — GT2 & HTD pulley generator",
  description:
    "Center distance, belt matching, and CAD export for GT2 2 mm, REV GT2 3 mm, and HTD 5M timing belts.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
        <DeviceShell>
          <Suspense fallback={<div className="h-11 shrink-0 border-b border-line bg-surface" />}>
            <SiteHeader />
          </Suspense>
          {children}
        </DeviceShell>
      </body>
    </html>
  );
}

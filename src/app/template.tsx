"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";

/** Next.js mounts this around every page under src/app. No other template exists. */
export default function Template({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="flex min-h-0 flex-1 flex-col overflow-auto"
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

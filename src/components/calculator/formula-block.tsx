"use client";

import katex from "katex";

export function Formula({ tex, display = false }: { tex: string; display?: boolean }) {
  const html = katex.renderToString(tex, {
    throwOnError: false,
    displayMode: display,
    output: "html",
  });
  return (
    <div
      className={display ? "overflow-x-auto py-0.5" : "inline"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

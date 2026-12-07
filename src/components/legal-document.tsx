import type { ReactNode } from "react";

export function LegalDocument({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="glass mx-auto my-4 w-full max-w-3xl px-6 py-8 text-[15px] leading-relaxed text-primary">
        <p className="font-mono text-[11px] text-muted-foreground">{kicker}</p>
        <h1 className="mt-1 text-[22px] text-primary">{title}</h1>
        <div className="mt-6 space-y-6 [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:text-[15px] [&_li]:mt-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
    </article>
  );
}

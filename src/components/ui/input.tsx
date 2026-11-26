import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-8 w-full rounded-[2px] border border-line bg-canvas px-2 font-mono text-[13px] text-primary outline-none transition-colors placeholder:text-muted-foreground focus:border-accent",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

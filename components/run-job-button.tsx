"use client";

import { useFormStatus } from "react-dom";
import { pillButtonClass } from "@/components/ui";

// "Run now" on /ops/autopilot: says it's running while the job works,
// which can take a few minutes, and can't be pressed twice meanwhile.
export function RunJobButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={pillButtonClass}
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Running… this can take a few minutes" : `Run ${label} now`}
    </button>
  );
}

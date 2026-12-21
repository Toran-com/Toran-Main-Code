"use client";

import { useSyncExternalStore } from "react";
import { keepEnded } from "@/lib/seva-history";

// The slots this phone has taken. Toran keeps no names (decision 0013), so
// the only record of who took a slot is here, in the browser's storage:
// enough to show "You're on Kitchen", add it to a calendar and give it back.

export type MySlot = {
  slot: string;
  shift: string;
  event: string;
  role: string;
  label: string;
  starts_at: string;
  ends_at: string;
  title: string;
  place: string;
  path: string;
};

const KEY = "toran:seva-slots";
const CHANGED = "toran:seva-slots-changed";
const NONE: MySlot[] = [];

let lastRaw: string | null = null;
let lastSlots: MySlot[] = NONE;

export function readSlots(): MySlot[] {
  let raw = "[]";
  try {
    raw = localStorage.getItem(KEY) ?? "[]";
  } catch {
    // Storage can be blocked (private browsing); then nothing is kept.
  }
  if (raw !== lastRaw) {
    lastRaw = raw;
    try {
      const parsed: unknown = JSON.parse(raw);
      lastSlots = Array.isArray(parsed) ? (parsed as MySlot[]) : NONE;
    } catch {
      lastSlots = NONE;
    }
  }
  return lastSlots;
}

export function writeSlots(slots: MySlot[]) {
  // Shifts that have ended go into the record of seva done (My Toran),
  // then slots are forgotten here a week after their shift ended.
  keepEnded(slots);
  const cutoff = Date.now() - 7 * 86_400_000;
  const kept = slots.filter((s) => Date.parse(s.ends_at) > cutoff);
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    // Nothing more we can do; the slot is still taken.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

// Slots saved on another phone (My Toran's "move to a new phone"), added
// to the ones here.
export function addSlots(slots: MySlot[]) {
  const known = new Set(readSlots().map((s) => s.slot));
  writeSlots([...readSlots(), ...slots.filter((s) => !known.has(s.slot))]);
}

export function useMySlots(): MySlot[] {
  return useSyncExternalStore(subscribe, readSlots, () => NONE);
}

// The mandir a slot is at, from its page's address
// (/mandirs/<slug>/events/<id>/seva, or the same under /gu).
export function slotMandir(slot: MySlot): string {
  return /\/mandirs\/([^/]+)\//.exec(slot.path)?.[1] ?? "";
}

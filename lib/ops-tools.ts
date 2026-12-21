import type { OpsIconName } from "@/components/ops-icon";

// The admin area's tools, grouped by what the work is: the menu
// (components/ops-nav.tsx) and the dashboard's cards both come from here.

export type OpsCountKey = "claims" | "attention" | "review";
export type OpsCounts = Partial<Record<OpsCountKey, number>>;

export type OpsTool = {
  href: string;
  label: string;
  about: string;
  icon: OpsIconName;
  count?: OpsCountKey;
  // More pages under the same name, as tabs along its top
  // (components/ops-page.tsx).
  tabs?: { href: string; label: string }[];
};

export const OPS_GROUPS: { label: string; tools: OpsTool[] }[] = [
  {
    label: "Overview",
    tools: [
      {
        href: "/ops",
        label: "Dashboard",
        about: "Claims to check and how things stand.",
        icon: "grid",
        count: "claims",
      },
      {
        href: "/ops/attention",
        label: "Needs attention",
        about: "Reports, stale details and checks to follow up.",
        icon: "alert",
        count: "attention",
      },
      {
        href: "/ops/autopilot",
        label: "Autopilot",
        about:
          "How Toran's automatic updates went, what needs you, and Run now.",
        icon: "pulse",
      },
      {
        href: "/ops/today",
        label: "Numbers",
        about:
          "Today's visits, how the week went and who to approach next, and visits by page.",
        icon: "chart",
        tabs: [
          { href: "/ops/today", label: "Today" },
          { href: "/ops/growth", label: "This week" },
          { href: "/ops/stats", label: "By page" },
        ],
      },
    ],
  },
  {
    label: "Content",
    tools: [
      {
        href: "/ops/posters",
        label: "Review queue",
        about: "Posters and found events to check before they go live.",
        icon: "inbox",
        count: "review",
      },
      {
        href: "/ops/outreach",
        label: "Outreach",
        about:
          "Mandirs to invite, with what Toran already does for each and a message ready to send.",
        icon: "megaphone",
      },
      {
        href: "/ops/mandirs",
        label: "Mandirs",
        about: "Add, edit and hide mandirs, or import a list.",
        icon: "mandir",
      },
      {
        href: "/ops/duplicates",
        label: "Duplicates",
        about: "The same event listed twice, to merge.",
        icon: "copy",
      },
      {
        href: "/ops/websites",
        label: "Websites",
        about: "What the nightly job found on mandirs' websites.",
        icon: "globe",
      },
      {
        href: "/ops/accuracy",
        label: "Accuracy",
        about:
          "How often what Toran reads goes live as read, and how soon websites' changes reach it.",
        icon: "target",
      },
      {
        href: "/ops/festivals",
        label: "Festival dates",
        about: "The festival calendar every page uses.",
        icon: "calendar",
      },
    ],
  },
  {
    label: "Messages",
    tools: [
      {
        href: "/ops/digest",
        label: "Weekly emails",
        about:
          "The emails to families and to each committee, as they would go out.",
        icon: "mail",
        tabs: [
          { href: "/ops/digest", label: "To families" },
          { href: "/ops/committee-email", label: "To committees" },
        ],
      },
      {
        href: "/ops/translations",
        label: "Translations",
        about: "Gujarati and Hindi waiting for a reviewer.",
        icon: "language",
      },
    ],
  },
];

// The tool a page belongs to: the longest address (its own, or one of its
// tabs') the page's starts with.
export function currentTool(path: string): string {
  let best = { tool: "/ops", length: "/ops".length };
  for (const group of OPS_GROUPS) {
    for (const tool of group.tools) {
      for (const { href } of [tool, ...(tool.tabs ?? [])]) {
        if (
          (path === href || path.startsWith(`${href}/`)) &&
          href.length > best.length
        ) {
          best = { tool: tool.href, length: href.length };
        }
      }
    }
  }
  return best.tool;
}

// The tabs along the top of a page that shares its place in the menu.
export function opsTabs(path: string): { href: string; label: string }[] {
  const all = OPS_GROUPS.flatMap((g) => g.tools);
  return all.find((t) => t.tabs?.some((tab) => tab.href === path))?.tabs ?? [];
}

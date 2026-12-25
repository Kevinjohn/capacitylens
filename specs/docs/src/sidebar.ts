import type { StarlightUserConfig } from "@astrojs/starlight/types";
import type { StarlightRouteData } from "@astrojs/starlight/route-data";

type SidebarEntry = StarlightRouteData["sidebar"][number];

/** One top-level group per guide. Every page belongs to exactly one, and routeData.ts shows only that one. */
export const sidebar: NonNullable<StarlightUserConfig["sidebar"]> = [
  {
    label: "Start here",
    items: [
      { label: "What is CapacityLens?", link: "/getting-started/what-is-capacitylens" },
      { label: "Quick start", link: "/getting-started/quick-start" },
      { label: "Try the demo", link: "/getting-started/try-the-demo" },
      { label: "How it compares", link: "/getting-started/how-it-compares" },
    ],
  },
  {
    label: "Day-to-day usage",
    items: [
      { label: "Start here", link: "/using/" },
      { label: "Join your team", link: "/using/join-your-team" },
      { label: "Plan work as an Editor", link: "/using/editor" },
      { label: "Check the plan as a Viewer", link: "/using/viewer" },
      {
        label: "Page guide",
        items: [
          { label: "Schedule", link: "/using/read-the-schedule" },
          { label: "Overview", link: "/using/overview" },
          { label: "Resources", link: "/using/resources" },
          { label: "Disciplines", link: "/using/disciplines" },
          { label: "Clients and projects", link: "/using/projects" },
          { label: "Activities", link: "/using/activities" },
          { label: "Time off", link: "/using/time-off" },
        ],
      },
      {
        label: "When you need it",
        items: [
          { label: "Schedule and change work", link: "/using/schedule-work" },
          { label: "Settings", link: "/using/settings" },
          { label: "Help", link: "/using/help" },
          { label: "Account", link: "/using/account" },
          { label: "Team & access", link: "/using/team-access" },
          { label: "FAQ", link: "/using/faq" },
        ],
      },
    ],
  },
  {
    label: "Owner setup",
    items: [
      { label: "Start here", link: "/owner/" },
      { label: "Access your company", link: "/owner/create-your-company" },
      { label: "Appoint an Admin", link: "/owner/appoint-an-admin" },
      { label: "Owner responsibilities", link: "/owner/responsibilities" },
      { label: "Roles and permissions", link: "/getting-started/roles-and-permissions" },
      { label: "Owner FAQ", link: "/owner/faq" },
    ],
  },
  {
    label: "Admin and settings",
    items: [
      { label: "Start here", link: "/admin/" },
      { label: "Invite teammates", link: "/admin/invite-teammates" },
      { label: "Add people to the schedule", link: "/admin/add-people" },
      { label: "Choose company settings", link: "/admin/company-settings" },
      { label: "Prepare clients and work", link: "/admin/prepare-work" },
      { label: "Make the first booking", link: "/admin/first-booking" },
      { label: "Ongoing administration", link: "/admin/ongoing-administration" },
      { label: "Diagnostics", link: "/admin/diagnostics" },
      { label: "Admin FAQ", link: "/admin/faq" },
    ],
  },
  {
    label: "Install and run",
    items: [
      { label: "Start here", link: "/self-hosting/" },
      { label: "Install CapacityLens", link: "/self-hosting/install" },
      { label: "Deploy on a managed host", link: "/self-hosting/managed-vps/" },
      { label: "Install without Docker", link: "/self-hosting/install-without-docker" },
      { label: "Install with Docker", link: "/self-hosting/install-with-docker" },
      { label: "Configuration", link: "/self-hosting/configuration" },
      { label: "TLS and networking", link: "/self-hosting/tls-and-networking" },
      { label: "Verify and hand over", link: "/self-hosting/verify-and-hand-over" },
      { label: "Backups and restore", link: "/self-hosting/backups-and-restore" },
      { label: "Upgrades", link: "/self-hosting/upgrades" },
      { label: "Monitoring and health checks", link: "/self-hosting/monitoring" },
      { label: "Sign-in and access", link: "/sign-in/" },
      { label: "Recover a blocked ownership transfer", link: "/self-hosting/ownership-transfer-recovery" },
      { label: "When something goes wrong", link: "/self-hosting/incidents" },
      { label: "Install and operations FAQ", link: "/self-hosting/faq" },
    ],
  },
  {
    label: "Reference",
    items: [
      { label: "Glossary", link: "/reference/glossary" },
      { label: "Security and privacy", link: "/security/" },
      { label: "Privacy", link: "/security/privacy" },
      { label: "Reviews and compliance", link: "/security/reviews" },
      { label: "Architecture", link: "/reference/architecture" },
      { label: "How it is tested", link: "/reference/how-it-is-tested" },
      { label: "Code standards", link: "/reference/code-standards" },
      { label: "AdonisJS conventions", link: "/reference/adonisjs-conventions" },
      { label: "Philosophy", link: "/reference/philosophy" },
      { label: "Open source and contributing", link: "/open-source" },
    ],
  },
];

/** The groups leading to the current page, then the page itself; empty when the page is not listed. */
export const trailToCurrent = (entries: SidebarEntry[]): SidebarEntry[] => {
  for (const entry of entries) {
    if (entry.type === "link") {
      if (entry.isCurrent) return [entry];
      continue;
    }
    const below = trailToCurrent(entry.entries);
    if (below.length > 0) return [entry, ...below];
  }
  return [];
};

/** Every link in the entries, including those in nested groups, in reading order. */
export const linksIn = (entries: SidebarEntry[]): Extract<SidebarEntry, { type: "link" }>[] =>
  entries.flatMap((entry) => (entry.type === "link" ? [entry] : linksIn(entry.entries)));

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronsUpDown,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  Plug,
  Radar,
  Search,
  Send,
  Settings,
  ShieldBan,
  Sparkles,
  Target,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { OrgSwitcher, type OrgOption } from "@/components/dashboard/org-switcher";
import { ThemeToggle } from "@/components/dashboard/theme-toggle";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard,
  FolderKanban,
  Target,
  Send,
  Radar,
  Users,
  ListChecks,
  Inbox,
  CalendarDays,
  ChartNoAxesCombined,
  Activity,
  Plug,
  Wallet,
  Settings,
  Mail,
  ShieldBan,
};

const NAV = [
  { label: "Overview", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "Projects", href: "/dashboard/projects", icon: "FolderKanban" },
  { label: "ICP Builder", href: "/dashboard/icps", icon: "Target" },
  { label: "Email Studio", href: "/dashboard/emails", icon: "Mail" },
  { label: "Campaigns", href: "/dashboard/campaigns", icon: "Send" },
  { label: "Discover", href: "/dashboard/leads/discover", icon: "Radar" },
  { label: "Leads", href: "/dashboard/leads", icon: "Users" },
  { label: "Lead Lists", href: "/dashboard/lead-lists", icon: "ListChecks" },
  { label: "Suppressions", href: "/dashboard/suppressions", icon: "ShieldBan" },
  { label: "Inbox", href: "/dashboard/inbox", icon: "Inbox" },
  { label: "Meetings", href: "/dashboard/meetings", icon: "CalendarDays" },
  { label: "Analytics", href: "/dashboard/analytics", icon: "ChartNoAxesCombined" },
  { label: "Jobs", href: "/dashboard/jobs", icon: "Activity" },
  { label: "Integrations", href: "/dashboard/integrations", icon: "Plug" },
  { label: "Billing", href: "/dashboard/billing", icon: "Wallet" },
  { label: "Settings", href: "/dashboard/settings", icon: "Settings" },
] as const;

export function DashboardShell({
  children,
  org,
  organizations,
  userEmail,
  credits,
  unreadNotifications,
}: {
  children: React.ReactNode;
  org: OrgOption;
  organizations: OrgOption[];
  userEmail: string;
  credits: number;
  unreadNotifications: number;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function handleSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = search.trim();
    if (!term) return;
    router.push(`/dashboard/leads?q=${encodeURIComponent(term)}`);
  }

  const navItems = NAV.map((item) => {
    const Icon = ICONS[item.icon] ?? BarChart3;
    const active =
      item.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileOpen(false)}
        className={cn(
          "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          active
            ? "bg-primary/10 text-primary"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {item.label}
      </Link>
    );
  });

  return (
    <div className="min-h-screen bg-background">
      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-black/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-border bg-card transition-transform lg:translate-x-0",
          mobileOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-5">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="size-4" aria-hidden="true" />
            </span>
            Leadstar
          </Link>
          <button
            type="button"
            className="rounded-md p-1 text-muted-foreground lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">{navItems}</nav>
        <div className="border-t border-border p-3 text-xs text-muted-foreground">
          AI SDR workspace · Phase 3
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            className="rounded-md p-2 text-muted-foreground lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>

          <OrgSwitcher current={org} organizations={organizations} />

          <form onSubmit={handleSearch} className="ml-auto hidden max-w-sm flex-1 sm:block">
            <label className="relative block">
              <span className="sr-only">Search leads</span>
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden="true" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search leads…"
                className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </label>
          </form>

          <Link
            href="/dashboard/billing"
            className="hidden items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium sm:inline-flex"
          >
            <Wallet className="size-3.5" aria-hidden="true" />
            {credits} credits
          </Link>
          <ThemeToggle />
          <Link
            href="/dashboard/notifications"
            aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ""}`}
            className="relative inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Bell className="size-4" aria-hidden="true" />
            {unreadNotifications ? (
              <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-destructive" />
            ) : null}
          </Link>
          <div className="group relative">
            <button
              type="button"
              className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm"
              aria-label="Account menu"
            >
              <span className="hidden max-w-40 truncate text-muted-foreground sm:inline">
                {userEmail}
              </span>
              <ChevronsUpDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </button>
            <div className="invisible absolute right-0 top-full z-50 mt-1 w-44 rounded-md border border-border bg-card p-1 opacity-0 shadow-lg transition group-hover:visible group-hover:opacity-100 focus-within:visible focus-within:opacity-100">
              <Link
                href="/dashboard/settings"
                className="flex items-center gap-2 rounded px-2 py-2 text-sm hover:bg-muted"
              >
                <Settings className="size-4" aria-hidden="true" /> Settings
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-sm hover:bg-muted"
              >
                <LogOut className="size-4" aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ChevronRight,
  ClipboardList,
  Download,
  FileBarChart,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import { usePwaInstall } from "@/hooks/use-pwa-install";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { ROLE_META } from "@/features/qc/constants";
import type { Actor } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { RoleBadge } from "@/components/shared/status-badges";
import { ConnectionStatusPill } from "@/components/shared/connection-status";
import { HelpSheet } from "@/components/shared/help-sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

interface NavItem {
  label: string;
  shortLabel: string;
  href: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  superAdminOnly?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Operations",
    items: [
      { label: "Dashboard", shortLabel: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      {
        label: "Receiving / QC Records",
        shortLabel: "Records",
        href: "/receiving",
        icon: ClipboardList,
      },
      { label: "New QC Record", shortLabel: "New record", href: "/receiving/new", icon: FilePlus2 },
    ],
  },
  {
    label: "Analysis",
    items: [
      {
        label: "Reports",
        shortLabel: "Reports",
        href: "/reports",
        icon: FileBarChart,
        adminOnly: true,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        label: "Product Options",
        shortLabel: "Options",
        href: "/options",
        icon: Tags,
        adminOnly: true,
      },
      { label: "Users", shortLabel: "Users", href: "/users", icon: Users, superAdminOnly: true },
      { label: "Settings", shortLabel: "Settings", href: "/settings", icon: Settings, superAdminOnly: true },
    ],
  },
];

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  receiving: "Receiving / QC Records",
  new: "New QC Record",
  edit: "Edit Record",
  qc: "QC Record",
  reports: "Reports",
  print: "Print",
  users: "Users",
  options: "Product Options",
  settings: "Settings",
};

function visibleNav(actor: Actor): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => {
      if (item.superAdminOnly) return actor.role === "SUPER_ADMIN";
      if (item.adminOnly) return actor.role === "ADMIN" || actor.role === "SUPER_ADMIN";
      return true;
    }),
  })).filter((group) => group.items.length > 0);
}

function isNavActive(pathname: string, href: string): boolean {
  if (href === "/receiving") {
    return pathname === "/receiving" || (pathname.startsWith("/receiving/") && pathname !== "/receiving/new");
  }
  if (href === "/receiving/new") return pathname === "/receiving/new";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function looksLikeId(segment: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment) || segment.length > 24;
}

function buildCrumbs(pathname: string): Array<{ label: string; href?: string | undefined }> {
  const segments = pathname.split("/").filter(Boolean);
  const crumbs: Array<{ label: string; href?: string | undefined }> = [];
  let built = "";
  segments.forEach((segment, index) => {
    built += `/${segment}`;
    if (looksLikeId(segment)) {
      crumbs.push({
        label: "Record",
        href: index < segments.length - 1 ? built : undefined,
      });
      return;
    }
    const label = SEGMENT_LABELS[segment] ?? segment.replaceAll("-", " ");
    crumbs.push({ label, href: index < segments.length - 1 ? built : undefined });
  });
  return crumbs;
}

function NavLinks({
  actor,
  pathname,
  collapsed,
  onNavigate,
}: {
  actor: Actor;
  pathname: string;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const groups = visibleNav(actor);
  return (
    <nav className="scrollbar-none flex flex-1 flex-col gap-4 overflow-y-auto px-2 py-3" aria-label="Main navigation">
      {groups.map((group, groupIndex) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          {collapsed ? (
            groupIndex > 0 ? <div className="mx-auto mb-2 h-px w-6 bg-line" aria-hidden /> : null
          ) : (
            <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
              {group.label}
            </p>
          )}
          {group.items.map((item) => {
            const active = isNavActive(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                {...(onNavigate ? { onClick: onNavigate } : {})}
                aria-current={active ? "page" : undefined}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "group relative flex h-9 items-center gap-2.5 rounded-[4px] px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink",
                  active
                    ? "bg-accent text-white shadow-hard-sm"
                    : "text-ink-soft hover:bg-white hover:text-accent-strong",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-white" : "text-accent/70 group-hover:text-accent")} />
                {!collapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function Brand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/dashboard"
      className={cn(
        "flex items-center gap-2.5 border-b border-line px-4 py-4 focus-visible:outline-none",
        collapsed && "justify-center px-2",
      )}
      aria-label="QCMS dashboard"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent text-sm font-black tracking-tight text-white shadow-hard-sm">
        Q
      </span>
      {!collapsed ? (
        <span className="min-w-0">
          <span className="block font-serif text-lg font-semibold leading-none tracking-tight">QCMS</span>
          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.13em] text-muted">
            Quality Control
          </span>
        </span>
      ) : null}
    </Link>
  );
}

function UserMenu({ actor }: { actor: Actor }) {
  const router = useRouter();
  const signOut = useSignOut();
  const signingOut = signOut.isPending;
  const pwaInstall = usePwaInstall();

  async function handleInstall() {
    try {
      const accepted = await pwaInstall.install();
      if (accepted) toast.success("QCMS was installed.");
    } catch {
      toast.error("Could not open the install prompt. Use your browser menu instead.");
    }
  }

  async function handleSignOut() {
    try {
      await signOut.mutateAsync();
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("Could not sign out. Try again.");
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex items-center gap-2.5 rounded-[4px] border border-transparent px-1.5 py-1 text-left transition-colors hover:border-line hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
          aria-label="Open user menu"
        >
          <span           className="flex size-8 items-center justify-center rounded-full border border-accent/30 bg-accent-soft text-[11px] font-bold text-accent-strong">
            {initials(actor.name)}
          </span>
          <span className="hidden min-w-0 flex-col sm:flex">
            <span className="max-w-[150px] truncate text-[13px] font-semibold leading-tight text-ink">
              {actor.name}
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
              {ROLE_META[actor.role].label}
            </span>
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuLabel>Signed in as</DropdownMenuLabel>
        <div className="px-2 pb-2">
          <p className="truncate text-[13px] font-semibold text-ink">{actor.name}</p>
          <p className="truncate text-xs text-muted">{actor.email}</p>
          <div className="mt-2">
            <RoleBadge role={actor.role} />
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard">
            <LayoutDashboard />
            Dashboard
          </Link>
        </DropdownMenuItem>
        {actor.role === "SUPER_ADMIN" ? (
          <DropdownMenuItem asChild>
            <Link href="/settings">
              <ShieldCheck />
              System settings
            </Link>
          </DropdownMenuItem>
        ) : null}
        {pwaInstall.canInstall ? (
          <DropdownMenuItem
            onSelect={(event) => {
              event.preventDefault();
              void handleInstall();
            }}
          >
            <Download />
            Install app
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={(event) => {
            event.preventDefault();
            void handleSignOut();
          }}
          disabled={signingOut}
          className="text-reject focus:bg-reject-soft"
        >
          <LogOut />
          {signingOut ? "Signing out…" : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function DashboardShell({ actor, children }: { actor: Actor; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const showHeaderTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const crumbs = buildCrumbs(pathname);

  useEffect(() => {
    function handleScroll() {
      if (window.scrollY <= 8) {
        setHeaderHidden(false);
        if (showHeaderTimer.current) clearTimeout(showHeaderTimer.current);
        showHeaderTimer.current = null;
        return;
      }
      setHeaderHidden(true);
      if (showHeaderTimer.current) clearTimeout(showHeaderTimer.current);
      showHeaderTimer.current = setTimeout(() => setHeaderHidden(false), 650);
    }

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (showHeaderTimer.current) clearTimeout(showHeaderTimer.current);
    };
  }, []);

  return (
    <div className="flex min-h-dvh bg-paper">
      {/* Desktop sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 66 : 252 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-paper-2 lg:flex"
      >
        <Brand collapsed={collapsed} />
        <NavLinks actor={actor} pathname={pathname} collapsed={collapsed} />
        <div className={cn("border-t border-line px-3 py-3", collapsed && "flex justify-center px-1")}>
          {collapsed ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen />
            </Button>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted">
                  Receiving &amp; QC operations
                </p>
                <p className="mt-0.5 text-[11px] text-muted">Internal workspace</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <PanelLeftClose />
              </Button>
            </div>
          )}
        </div>
      </motion.aside>

      {/* Mobile drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" aria-describedby={undefined}>
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Brand />
          <NavLinks
            actor={actor}
            pathname={pathname}
            collapsed={false}
            onNavigate={() => setMobileOpen(false)}
          />
          <div className="border-t border-line px-4 py-3">
            <p className="truncate text-[13px] font-semibold text-ink">{actor.name}</p>
            <p className="truncate text-xs text-muted">{actor.email}</p>
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-line bg-white/92 px-3 backdrop-blur-sm transition-transform duration-300 ease-out will-change-transform sm:px-5",
            headerHidden && "-translate-y-full",
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px]">
              <Link
                href="/dashboard"
                className="hidden shrink-0 rounded-[3px] px-1 py-0.5 font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:inline"
              >
                QCMS
              </Link>
              {crumbs.map((crumb, index) => (
                <span key={`${crumb.label}-${index}`} className="flex min-w-0 items-center gap-1">
                  <ChevronRight className="size-3.5 shrink-0 text-line-strong" aria-hidden />
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="truncate rounded-[3px] px-1 py-0.5 font-medium text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="truncate px-1 py-0.5 font-semibold text-ink" aria-current="page">
                      {crumb.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <HelpSheet role={actor.role} />
            <ConnectionStatusPill />
            <Button asChild size="sm" className="hidden sm:inline-flex">
              <Link href="/receiving/new">
                <FilePlus2 />
                New record
              </Link>
            </Button>
            <UserMenu actor={actor} />
          </div>
        </header>

        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="paper-grain mx-auto w-full max-w-[1460px] flex-1 px-4 py-7 sm:px-8 lg:px-12 lg:py-10"
          id="main-content"
        >
          {children}
        </motion.main>
      </div>
    </div>
  );
}

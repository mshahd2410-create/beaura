"use client";

import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import {
  LayoutDashboard, Users, UserCheck, CalendarCheck, MessageSquare,
  Clock3, BarChart3, Settings, Menu, X, Wallet, LogOut, Tag,
  CreditCard, ReceiptText, Activity, History, ShieldAlert,
  Banknote, ClipboardList, Sparkles, ChevronRight, Gauge, Route, Award, Share2
} from "lucide-react";

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
      { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck },
      { href: "/admin/booking-journey", label: "Booking journey", icon: Route },
      { href: "/admin/cancellation-requests", label: "Canceled bookings", icon: ClipboardList, badge: "cancellations" },
      { href: "/admin/kpis", label: "KPI matrix", icon: Gauge },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/admin/brides", label: "Customers", icon: Users },
      { href: "/admin/muas", label: "Makeup artists", icon: UserCheck },
      { href: "/admin/tiers", label: "Tier Management", icon: Award, badge: "tiers" },
      { href: "/admin/approvals", label: "Artist approvals", icon: Clock3, badge: "approvals" },
      { href: "/admin/artist-monitoring", label: "Artist monitoring", icon: Activity, badge: "monitoring" },
      { href: "/admin/risk-management", label: "Customer & artist risk", icon: ShieldAlert, badge: "risk" },
    ],
  },
  {
    label: "Money",
    items: [
      { href: "/admin/pending-deposits", label: "Deposits & transfers", icon: Banknote, badge: "deposits" },
      { href: "/admin/mua-debts", label: "MUA debts", icon: Wallet, badge: "debts" },
      { href: "/admin/finance", label: "Finance overview", icon: ReceiptText },
      { href: "/admin/payment-proofs", label: "Payment proofs", icon: CreditCard, badge: "proofs" },
      { href: "/admin/wallets", label: "Wallet balances", icon: Wallet, badge: "wallets" },
    ],
  },
  {
    label: "Growth & support",
    items: [
      { href: "/admin/promotions", label: "Marketing & promotions", icon: Tag },
      { href: "/admin/referrals", label: "MUA referrals", icon: Share2 },
      { href: "/admin/support", label: "Support inbox", icon: MessageSquare, badge: "support" },
      { href: "/admin/reports", label: "Reports & disputes", icon: BarChart3, badge: "reports" },
    ],
  },
  {
    label: "Control",
    items: [
      { href: "/admin/activity-alerts", label: "Activity & alerts", icon: ShieldAlert },
      { href: "/admin/audit-logs", label: "Audit log", icon: History },
      { href: "/admin/settings", label: "Settings", icon: Settings },
    ],
  },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const router = useRouter();

  useEffect(() => { setOpen(false); }, [pathname]);

  useEffect(() => {
    let active = true;
    const loadBadges = async () => {
      const count = async (table: string, apply?: (query: any) => any) => {
        let query = supabase.from(table).select("*", { count: "exact", head: true });
        if (apply) query = apply(query);
        const result = await query;
        return result.error ? 0 : result.count || 0;
      };
      const [cancellations, approvals, monitoring, risk, deposits, debts, proofs, wallets, support, reports, tiers] = await Promise.all([
        count("bookings", q => q.like("status", "cancelled%")),
        count("mua_profiles", q => q.eq("verified", false).eq("status", "active")),
        count("mua_profiles", q => q.eq("status", "suspended")),
        count("reports", q => q.neq("status", "resolved")),
        count("booking_deposit_transfers", q => q.eq("status", "pending")),
        count("mua_debts", q => q.gt("remaining_amount", 0)),
        count("bookings", q => q.eq("payment_proof_status", "pending_review")),
        count("wallet_cash_requests", q => q.eq("status", "pending")),
        count("support_tickets", q => q.eq("status", "open")),
        count("reports", q => q.neq("status", "resolved")),
        count("mua_tier_change_requests", q => q.eq("status", "pending")),
      ]);
      if (active) setBadges({ cancellations, approvals, monitoring, risk, deposits, debts, proofs, wallets, support, reports, tiers });
    };
    void loadBadges();
    const channel = supabase.channel("admin-navigation-counters")
      .on("postgres_changes", { event: "*", schema: "public", table: "bookings" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "booking_deposit_transfers" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_profiles" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_debts" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "wallet_cash_requests" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "support_tickets" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => void loadBadges())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_tier_change_requests" }, () => void loadBadges())
      .subscribe();
    return () => { active = false; void supabase.removeChannel(channel); };
  }, []);

  return (
    <div className="min-h-screen bg-[#faf8fb] text-[#211823]">
      {open && <button onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-[#211823]/35 backdrop-blur-sm lg:hidden" aria-label="Close menu" />}
      <aside className={`fixed inset-y-0 left-0 z-50 flex w-[86%] max-w-[320px] flex-col border-r border-[#eee5ec] bg-white shadow-2xl transition-transform duration-300 lg:hidden ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <SidebarContent pathname={pathname} badges={badges} mobile onClose={() => setOpen(false)} onLogout={async () => { await supabase.auth.signOut(); router.replace("/login"); }} />
      </aside>

      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[276px] shrink-0 border-r border-[#eee5ec] bg-white lg:flex lg:flex-col">
          <SidebarContent pathname={pathname} badges={badges} onLogout={async () => { await supabase.auth.signOut(); router.replace("/login"); }} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-[#eee5ec] bg-white/90 backdrop-blur-xl">
            <div className="flex h-[72px] items-center justify-between px-4 sm:px-8">
              <div className="flex items-center gap-3">
                <button onClick={() => setOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-[#eee5ec] bg-white lg:hidden" aria-label="Open menu"><Menu size={18} /></button>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#a16c8a]">Beaura operations</p>
                  <p className="mt-0.5 text-sm font-medium text-[#332733]">{currentSection(pathname)}</p>
                </div>
              </div>
              <Link href="/admin" className="inline-flex items-center gap-2 rounded-full border border-[#eee5ec] px-3 py-2 text-xs font-medium text-[#6f6077] transition hover:border-[#caa8bb] hover:text-[#332733]">
                <Sparkles size={14} /> Admin workspace
              </Link>
            </div>
          </header>
          <main className="min-w-0 flex-1 p-4 sm:p-7 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

function currentSection(pathname: string) {
  for (const group of NAV_GROUPS) {
    const item = group.items.find((entry) => entry.href === "/admin" ? pathname === "/admin" : pathname === entry.href || pathname.startsWith(entry.href + "/"));
    if (item) return item.label;
  }
  return "Admin workspace";
}

function SidebarContent({ pathname, badges, onClose, mobile = false, onLogout }: {
  pathname: string; badges: Record<string, number>; onClose?: () => void; mobile?: boolean; onLogout: () => void;
}) {
  return (
    <>
      <div className="border-b border-[#eee5ec] px-5 pb-5 pt-6">
        <div className="flex items-center justify-between">
          <Link href="/admin" className="text-[2rem] font-light tracking-[-0.09em] text-[#211823]">Beaura<span className="text-[#bd8ca7]">.</span></Link>
          {mobile && <button onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-[#eee5ec]" aria-label="Close menu"><X size={17} /></button>}
        </div>
        <div className="mt-5 rounded-2xl bg-[#fbf5f8] p-4">
          <div className="flex items-center gap-2 text-[#a16c8a]"><Sparkles size={14} /><span className="text-[10px] font-semibold uppercase tracking-[0.2em]">Admin workspace</span></div>
          <p className="mt-2 text-sm font-medium text-[#332733]">The Beaura control room</p>
          <p className="mt-1 text-xs leading-5 text-[#897b87]">People, bookings, money and customer care.</p>
        </div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-4 py-5">
        {NAV_GROUPS.map((group) => (
          <section key={group.label}>
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#aa9ba7]">{group.label}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.href === "/admin" ? pathname === "/admin" : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link key={item.href} href={item.href} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition ${active ? "bg-[#f7edf2] font-semibold text-[#8f5575]" : "text-[#716572] hover:bg-[#faf7f9] hover:text-[#332733]"}`}>
                    <Icon size={16} className={active ? "text-[#a16c8a]" : "text-[#a99ba7]"} />
                    <span className="flex-1">{item.label}</span>
                    {item.badge && badges[item.badge] > 0 && <span className="min-w-5 rounded-full bg-[#f5e5ed] px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums text-[#945d7c]">{badges[item.badge] > 99 ? "99+" : badges[item.badge]}</span>}
                    {active && <ChevronRight size={14} />}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </nav>
      <div className="border-t border-[#eee5ec] p-4">
        <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#a34f63] transition hover:bg-red-50"><LogOut size={16} />Log out</button>
        <p className="px-3 pt-1 text-[10px] text-[#aa9ba7]">BEAURA · ADMIN</p>
      </div>
    </>
  );
}

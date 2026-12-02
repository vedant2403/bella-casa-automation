"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MessageSquare,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  TicketCheck,
  Trash2,
  Users,
  Utensils,
} from "lucide-react";

interface Reward {
  id: number;
  guest_id: number;
  code: string;
  title: string;
  status: string;
  issued_at: string;
  expires_at: string;
}

interface Guest {
  id: number;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  loyalty_points: number;
  visits: number;
  referral_code: string;
  referred_by: string | null;
  table_id: string | null;
  created_at: string;
  rewards: Reward[];
}

interface TableItem {
  id: string;
  label: string;
  scans: number;
}

interface MenuItem {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  allergens: string;
  dietary_tags: string;
  is_top_pick: number;
  available: number;
}

interface OrderItem {
  id: number;
  table_id: string;
  items_json: string;
  total: number;
  status: string;
  created_at: string;
}

interface ReviewItem {
  id: number;
  guest_name: string;
  table_id: string | null;
  rating: number;
  comment: string;
  posted_to_google: number;
  created_at: string;
}

interface Stats {
  totalGuests: number;
  activeRewards: number;
  redeemedRewards: number;
  totalOrders: number;
  totalRevenue: number;
  avgRating: number;
  totalReviews: number;
  googleReviews: number;
  messagesSent: number;
  referralsConverted: number;
}

type AdminTab = "qr" | "automations" | "guests" | "orders" | "menu";

export default function AdminDashboardPage() {
  const [tab, setTab] = useState<AdminTab>("qr");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [tables, setTables] = useState<TableItem[]>([]);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  // Table creation
  const [newTableLabel, setNewTableLabel] = useState("");
  const [copiedTable, setCopiedTable] = useState<string | null>(null);

  // Reward redemption
  const [redeemCode, setRedeemCode] = useState("");
  const [redeemResult, setRedeemResult] = useState<{ ok: boolean; text: string } | null>(null);

  // Automations
  const [dayOffset, setDayOffset] = useState(0);
  const [runningAuto, setRunningAuto] = useState(false);
  const [autoLogs, setAutoLogs] = useState<string[]>([]);

  // New menu item
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState("Mains");
  const [itemDesc, setItemDesc] = useState("");
  const [itemPrice, setItemPrice] = useState("16");
  const [itemGlutenFree, setItemGlutenFree] = useState(false);
  const [itemVeg, setItemVeg] = useState(false);

  // Settings save
  const [savingSettings, setSavingSettings] = useState(false);

  async function fetchAdminData() {
    const res = await fetch("/api/state");
    const data = await res.json();
    setSettings(data.settings || {});
    setTables(data.tables || []);
    setGuests(data.guests || []);
    setMenuItems(data.menuItems || []);
    setOrders(data.orders || []);
    setReviews(data.reviews || []);
    setStats(data.stats || null);
    setDayOffset(Number(data.settings?.simulated_day_offset || "0"));

    const origin = window.location.origin;
    const entries = await Promise.all(
      (data.tables || []).map(async (t: TableItem) => {
        const target = `${origin}/table/${encodeURIComponent(t.id)}`;
        const qrRes = await fetch(
          `/api/qr?tableId=${encodeURIComponent(t.id)}&url=${encodeURIComponent(target)}`
        );
        const qrData = await qrRes.json();
        return [t.id, qrData.dataUrl] as const;
      })
    );
    setQrMap(Object.fromEntries(entries));
    setLoading(false);
  }

  async function refreshState() {
    setLoading(true);
    try {
      await fetchAdminData();
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/state")
      .then((res) => res.json())
      .then(async (data) => {
        if (!active) return;
        setSettings(data.settings || {});
        setTables(data.tables || []);
        setGuests(data.guests || []);
        setMenuItems(data.menuItems || []);
        setOrders(data.orders || []);
        setReviews(data.reviews || []);
        setStats(data.stats || null);
        setDayOffset(Number(data.settings?.simulated_day_offset || "0"));

        const origin = window.location.origin;
        const entries = await Promise.all(
          (data.tables || []).map(async (t: TableItem) => {
            const target = `${origin}/table/${encodeURIComponent(t.id)}`;
            const qrRes = await fetch(
              `/api/qr?tableId=${encodeURIComponent(t.id)}&url=${encodeURIComponent(target)}`
            );
            const qrData = await qrRes.json();
            return [t.id, qrData.dataUrl] as const;
          })
        );
        if (active) {
          setQrMap(Object.fromEntries(entries));
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!newTableLabel.trim()) return;
    const res = await fetch("/api/tables", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: newTableLabel }),
    });
    if (res.ok) {
      setNewTableLabel("");
      await refreshState();
    }
  }

  async function handleDeleteTable(id: string) {
    await fetch(`/api/tables?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await refreshState();
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    if (!redeemCode.trim()) return;
    setRedeemResult(null);
    const res = await fetch("/api/rewards/redeem", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: redeemCode }),
    });
    const data = await res.json();
    if (res.ok) {
      setRedeemResult({
        ok: true,
        text: `Redeemed ${data.reward.code} for ${data.guest.name}! +${data.pointsEarned} loyalty points awarded & referral SMS sent.`,
      });
      setRedeemCode("");
      await refreshState();
    } else {
      setRedeemResult({ ok: false, text: data.error || "Failed to redeem." });
    }
  }

  async function handleRunAutomations(offsetToUse: number) {
    setRunningAuto(true);
    try {
      const res = await fetch("/api/automations/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayOffset: offsetToUse, persistOffset: true }),
      });
      const data = await res.json();
      setDayOffset(data.dayOffset);
      const summaryLine = `Checked at +${data.dayOffset}d: ${data.birthdaysSent} birthday gift(s), ${data.remindersSent} 7-day reminder(s), ${data.expiredUpdated} expired.`;
      setAutoLogs([summaryLine, ...(data.logs || [])]);
      await refreshState();
    } finally {
      setRunningAuto(false);
    }
  }

  async function handleToggleMenu(item: MenuItem) {
    await fetch("/api/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, available: item.available === 0 }),
    });
    await refreshState();
  }

  async function handleAddMenuItem(e: React.FormEvent) {
    e.preventDefault();
    if (!itemName.trim()) return;
    const dietaryTags: string[] = [];
    const allergens: string[] = [];
    if (itemGlutenFree) dietaryTags.push("gluten-free");
    else allergens.push("gluten");
    if (itemVeg) dietaryTags.push("vegetarian");

    await fetch("/api/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: itemName,
        category: itemCategory,
        description: itemDesc || "Chef's special",
        price: Number(itemPrice) || 14,
        dietaryTags,
        allergens,
        ingredients: `${itemName} ${itemDesc}`.toLowerCase(),
      }),
    });
    setItemName("");
    setItemDesc("");
    await refreshState();
  }

  async function handleOrderStatus(id: number, status: string) {
    await fetch("/api/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    await refreshState();
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await fetch("/api/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurant_name: settings.restaurant_name || "Bella Casa",
          welcome_offer_reward: settings.welcome_offer_reward || "FREE APPETIZER",
          google_review_url: settings.google_review_url || "",
        }),
      });
      await refreshState();
    } finally {
      setSavingSettings(false);
    }
  }

  const activeRewardCodes = guests.flatMap((g) =>
    g.rewards.filter((r) => r.status === "active").map((r) => ({ ...r, guestName: g.name }))
  );

  return (
    <div className="min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Hub
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-white">
                {settings.restaurant_name || "Bella Casa"} · Owner Console
              </h1>
              <p className="text-xs text-zinc-400">
                QR Table Generator, Reward Redemption, AI Menu, and Retention Automations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/table/1"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10 transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Guest View
            </Link>
            <Link
              href="/inbox"
              className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/40 bg-violet-500/15 px-3.5 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-500/25 transition"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS Inbox ({stats?.messagesSent ?? 0})
            </Link>
            <button
              onClick={refreshState}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        {stats && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Guests Captured", value: stats.totalGuests, sub: `${stats.referralsConverted} referrals` },
              { label: "Active Rewards", value: stats.activeRewards, sub: `${stats.redeemedRewards} redeemed` },
              { label: "Orders Placed", value: stats.totalOrders, sub: `$${stats.totalRevenue.toFixed(0)} revenue` },
              { label: "Avg Rating", value: `${stats.avgRating} ★`, sub: `${stats.googleReviews} on Google` },
              { label: "SMS Sent", value: stats.messagesSent, sub: "Automated texts" },
              { label: "Table Scans", value: tables.reduce((a, t) => a + t.scans, 0), sub: `${tables.length} active QR codes` },
            ].map((kpi) => (
              <div key={kpi.label} className="violet-card rounded-2xl p-4">
                <div className="text-[11px] font-medium text-zinc-400">{kpi.label}</div>
                <div className="mt-1 text-2xl font-bold text-white">{kpi.value}</div>
                <div className="mt-0.5 text-[11px] text-violet-300">{kpi.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {[
            { id: "qr", label: "QR Codes & Redeem", icon: QrCode },
            { id: "automations", label: "Automation Engine", icon: CalendarClock },
            { id: "guests", label: "Guests CRM", icon: Users },
            { id: "orders", label: "Orders & Reviews", icon: Star },
            { id: "menu", label: "Menu & Settings", icon: Utensils },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as AdminTab)}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? "bg-white text-zinc-950"
                    : "border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: QR CODES & REDEMPTION TERMINAL */}
        {tab === "qr" && (
          <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
            {/* Redemption Terminal */}
            <div className="violet-card violet-glow rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <TicketCheck className="h-5 w-5 text-violet-300" />
                <h2 className="text-base font-bold text-white">Staff Reward Redemption</h2>
              </div>
              <p className="text-xs text-zinc-400">
                Enter a guest&apos;s unique code when they return. Redeeming awards loyalty points and
                automatically sends the &ldquo;Bring a Friend&rdquo; referral SMS.
              </p>

              <form onSubmit={handleRedeem} className="space-y-3">
                <input
                  type="text"
                  placeholder="e.g. MJ-7K2Q"
                  value={redeemCode}
                  onChange={(e) => setRedeemCode(e.target.value.toUpperCase())}
                  className="w-full rounded-2xl border border-violet-500/40 bg-black/40 px-4 py-3 font-mono text-base font-bold uppercase tracking-widest text-white placeholder-zinc-600 focus:border-violet-400 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-full bg-white py-2.5 text-xs font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
                >
                  Redeem Reward Code
                </button>
              </form>

              {redeemResult && (
                <div
                  className={`rounded-2xl border p-3 text-xs ${
                    redeemResult.ok
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                      : "border-rose-500/40 bg-rose-500/10 text-rose-200"
                  }`}
                >
                  {redeemResult.text}
                </div>
              )}

              {activeRewardCodes.length > 0 && (
                <div className="pt-2">
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Active Codes (Click to Fill)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRewardCodes.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRedeemCode(r.code)}
                        className="rounded-lg border border-violet-400/30 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] text-violet-200 hover:bg-violet-500/20 cursor-pointer"
                      >
                        {r.code} ({r.guestName.split(" ")[0]})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* QR Code Generator */}
            <div className="violet-card rounded-3xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white">Table QR Code Kit</h2>
                  <p className="text-xs text-zinc-400">
                    Print or test table QR codes. Every scan opens the Welcome Offer Gate before the AI Menu.
                  </p>
                </div>

                <form onSubmit={handleAddTable} className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Table 4 or VIP 1"
                    value={newTableLabel}
                    onChange={(e) => setNewTableLabel(e.target.value)}
                    className="rounded-full border border-white/15 bg-black/40 px-3.5 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Table
                  </button>
                </form>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {tables.map((t) => {
                  const tableUrl =
                    typeof window !== "undefined"
                      ? `${window.location.origin}/table/${encodeURIComponent(t.id)}`
                      : `/table/${t.id}`;
                  return (
                    <div
                      key={t.id}
                      className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/40 p-4"
                    >
                      {qrMap[t.id] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={qrMap[t.id]}
                          alt={`QR for ${t.label}`}
                          className="h-24 w-24 shrink-0 rounded-xl border border-violet-400/30"
                        />
                      ) : (
                        <div className="h-24 w-24 shrink-0 animate-pulse rounded-xl bg-white/5" />
                      )}

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-white">{t.label}</span>
                          <span className="text-[11px] text-violet-300">{t.scans} scans</span>
                        </div>
                        <div className="truncate text-[11px] font-mono text-zinc-500">
                          /table/{t.id}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Link
                            href={`/table/${encodeURIComponent(t.id)}`}
                            className="rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-violet-100"
                          >
                            Open
                          </Link>
                          <button
                            onClick={async () => {
                              await navigator.clipboard.writeText(tableUrl);
                              setCopiedTable(t.id);
                              setTimeout(() => setCopiedTable(null), 1500);
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10 cursor-pointer"
                          >
                            <Copy className="h-3 w-3" />
                            {copiedTable === t.id ? "Copied" : "Copy"}
                          </button>
                          <a
                            href={`/api/qr?tableId=${encodeURIComponent(t.id)}&url=${encodeURIComponent(tableUrl)}&format=svg`}
                            download={`bella-casa-${t.id}-qr.svg`}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-white/10"
                          >
                            <Download className="h-3 w-3" />
                            SVG
                          </a>
                          {tables.length > 1 && (
                            <button
                              onClick={() => handleDeleteTable(t.id)}
                              className="rounded-full border border-white/10 p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                              title="Remove table"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: AUTOMATION ENGINE */}
        {tab === "automations" && (
          <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
            <div className="violet-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-violet-300" />
                <h2 className="text-base font-bold text-white">
                  Automated Customer Journey Rules
                </h2>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    title: "1. Welcome Offer Capture",
                    trigger: "Instant on QR form submit",
                    desc: "Generates unique 14-day code (e.g. MJ-7K2Q) and sends welcome SMS.",
                  },
                  {
                    title: "2. Birthday 7-Day Pre-Arrival",
                    trigger: "7 days before guest birthday",
                    desc: "Sends 'Your birthday is coming up! We have a special gift waiting for you.'",
                  },
                  {
                    title: "3. Day-7 Unredeemed Reminder",
                    trigger: "7 days after reward issued",
                    desc: "Sends 'We still owe you that free appetizer! Available for another 7 days.'",
                  },
                  {
                    title: "4. Post-Redemption Referral Loop",
                    trigger: "Instant when staff redeems code",
                    desc: "Awards +50 loyalty points & sends shareable Bring-a-Friend discount card.",
                  },
                ].map((rule) => (
                  <div
                    key={rule.title}
                    className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{rule.title}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Active
                      </span>
                    </div>
                    <div className="text-[11px] font-medium text-violet-300">{rule.trigger}</div>
                    <p className="text-xs text-zinc-400">{rule.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="violet-card violet-glow rounded-3xl p-6 space-y-4">
              <h2 className="text-base font-bold text-white">Time & Scheduler Simulator</h2>
              <p className="text-xs text-zinc-400">
                Test time-based triggers right now without waiting 7 days. Advance the simulated clock
                to trigger birthday & expiring-reward texts into the Guest SMS Inbox.
              </p>

              <div className="rounded-2xl border border-violet-400/30 bg-black/40 p-4 text-center">
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                  Simulated Clock Offset
                </div>
                <div className="mt-1 text-3xl font-extrabold text-violet-300">
                  +{dayOffset} days
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleRunAutomations(dayOffset)}
                  disabled={runningAuto}
                  className="rounded-full bg-white py-2.5 text-xs font-semibold text-zinc-950 hover:bg-violet-100 cursor-pointer"
                >
                  Run Now (+{dayOffset}d)
                </button>
                <button
                  onClick={() => handleRunAutomations(dayOffset + 7)}
                  disabled={runningAuto}
                  className="rounded-full bg-violet-600 py-2.5 text-xs font-semibold text-white hover:bg-violet-500 cursor-pointer"
                >
                  Advance +7 Days & Run
                </button>
              </div>
              <button
                onClick={() => handleRunAutomations(0)}
                disabled={runningAuto}
                className="w-full rounded-full border border-white/15 py-2 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
              >
                Reset Clock Offset to Day 0
              </button>

              {autoLogs.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-white/10 bg-black/50 p-3 text-[11px] text-zinc-300">
                  {autoLogs.map((l, idx) => (
                    <div key={idx}>• {l}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: GUESTS CRM */}
        {tab === "guests" && (
          <div className="violet-card rounded-3xl p-5 overflow-x-auto">
            <h2 className="mb-4 text-base font-bold text-white">Captured Guests CRM</h2>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="pb-3 pr-4">Guest</th>
                  <th className="pb-3 pr-4">Contact</th>
                  <th className="pb-3 pr-4">Birthday</th>
                  <th className="pb-3 pr-4">Reward Codes</th>
                  <th className="pb-3 pr-4">Points</th>
                  <th className="pb-3 pr-4">Referral</th>
                  <th className="pb-3">SMS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {guests.map((g) => (
                  <tr key={g.id} className="text-zinc-200">
                    <td className="py-3 pr-4 font-semibold text-white">
                      {g.name}
                      <div className="text-[11px] font-normal text-zinc-400">
                        Visits: {g.visits} {g.table_id ? `· Table ${g.table_id}` : ""}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div>{g.phone}</div>
                      <div className="text-zinc-400">{g.email}</div>
                    </td>
                    <td className="py-3 pr-4 font-mono">{g.birthday}</td>
                    <td className="py-3 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {g.rewards.map((r) => (
                          <span
                            key={r.id}
                            className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                              r.status === "active"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : r.status === "redeemed"
                                  ? "bg-violet-500/20 text-violet-300"
                                  : "bg-zinc-800 text-zinc-400"
                            }`}
                          >
                            {r.code} ({r.status})
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 pr-4 font-bold text-violet-300">{g.loyalty_points}</td>
                    <td className="py-3 pr-4">
                      <div className="font-mono text-[11px]">{g.referral_code}</div>
                      {g.referred_by && (
                        <div className="text-[10px] text-emerald-300">by {g.referred_by}</div>
                      )}
                    </td>
                    <td className="py-3">
                      <Link
                        href={`/inbox?guestId=${g.id}`}
                        className="rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 text-[11px] text-violet-200 hover:bg-violet-500/25"
                      >
                        View Thread
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 4: ORDERS & REVIEWS */}
        {tab === "orders" && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="violet-card rounded-3xl p-5 space-y-3">
              <h2 className="text-base font-bold text-white">Live Table Orders</h2>
              {orders.length === 0 ? (
                <p className="text-xs text-zinc-400">
                  No orders yet. Place an order from the Guest AI Menu!
                </p>
              ) : (
                orders.map((o) => {
                  const items = JSON.parse(o.items_json) as Array<{
                    name: string;
                    qty: number;
                    price: number;
                  }>;
                  return (
                    <div
                      key={o.id}
                      className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">
                          Order #{o.id} · Table {o.table_id}
                        </span>
                        <span className="font-bold text-violet-300">${o.total.toFixed(2)}</span>
                      </div>
                      <div className="text-xs text-zinc-300">
                        {items.map((i) => `${i.qty}× ${i.name}`).join(", ")}
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        {["preparing", "served", "completed"].map((st) => (
                          <button
                            key={st}
                            onClick={() => handleOrderStatus(o.id, st)}
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase cursor-pointer ${
                              o.status === st
                                ? "bg-violet-500 text-white"
                                : "border border-white/15 text-zinc-400 hover:text-white"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="violet-card rounded-3xl p-5 space-y-3">
              <h2 className="text-base font-bold text-white">Guest Ratings & Google Reviews</h2>
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-white/10 bg-black/40 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{rev.guest_name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        rev.posted_to_google
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {rev.posted_to_google ? "Shared to Google" : "Private Feedback"}
                    </span>
                  </div>
                  <div className="text-xs text-violet-300">
                    {"★".repeat(rev.rating)}
                    {"☆".repeat(5 - rev.rating)}
                  </div>
                  <p className="text-xs text-zinc-300">{rev.comment}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 5: MENU & SETTINGS */}
        {tab === "menu" && (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            <div className="violet-card rounded-3xl p-5 space-y-4">
              <h2 className="text-base font-bold text-white">AI Menu Catalog</h2>

              <form onSubmit={handleAddMenuItem} className="grid gap-2 sm:grid-cols-4">
                <input
                  type="text"
                  placeholder="Dish name"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder-zinc-500 sm:col-span-2"
                />
                <select
                  value={itemCategory}
                  onChange={(e) => setItemCategory(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/80 px-3 py-2 text-xs text-white"
                >
                  <option>Starters</option>
                  <option>Mains</option>
                  <option>Desserts</option>
                  <option>Drinks</option>
                </select>
                <input
                  type="number"
                  placeholder="Price"
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  placeholder="Ingredients / description"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder-zinc-500 sm:col-span-2"
                />
                <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                  <input
                    type="checkbox"
                    checked={itemGlutenFree}
                    onChange={(e) => setItemGlutenFree(e.target.checked)}
                  />
                  Gluten-Free
                </label>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={itemVeg}
                      onChange={(e) => setItemVeg(e.target.checked)}
                    />
                    Veg
                  </label>
                  <button
                    type="submit"
                    className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-violet-100 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </form>

              <div className="divide-y divide-white/10">
                {menuItems.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <span className="font-semibold text-white">{m.name}</span>{" "}
                      <span className="text-zinc-500">({m.category})</span>
                      <div className="text-[11px] text-zinc-400">{m.description}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-white">${m.price}</span>
                      <button
                        onClick={() => handleToggleMenu(m)}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                          m.available
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {m.available ? "Available" : "Hidden"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="violet-card rounded-3xl p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-violet-300" />
                <h2 className="text-base font-bold text-white">Restaurant Settings</h2>
              </div>
              <form onSubmit={handleSaveSettings} className="space-y-3 text-xs">
                <div>
                  <label className="text-zinc-400">Restaurant Name</label>
                  <input
                    type="text"
                    value={settings.restaurant_name || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, restaurant_name: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-zinc-400">Welcome Reward Title</label>
                  <input
                    type="text"
                    value={settings.welcome_offer_reward || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, welcome_offer_reward: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-zinc-400">Google Review Link</label>
                  <input
                    type="url"
                    value={settings.google_review_url || ""}
                    onChange={(e) =>
                      setSettings({ ...settings, google_review_url: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="w-full rounded-full bg-white py-2.5 font-semibold text-zinc-950 hover:bg-violet-100 cursor-pointer"
                >
                  {savingSettings ? "Saving..." : "Save Settings"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

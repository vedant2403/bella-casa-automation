"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Gift,
  MessageSquare,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Star,
  Ticket,
  Users,
  UtensilsCrossed,
} from "lucide-react";

type Step = "offer" | "capture" | "reward" | "menu" | "order_success" | "review" | "pass";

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

interface Guest {
  id: number;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  loyalty_points: number;
  visits: number;
  referral_code: string;
}

interface Reward {
  id: number;
  code: string;
  title: string;
  subtitle: string;
  status: string;
  expires_at: string;
}

interface AiItem {
  id: number;
  name: string;
  description: string;
  price: number;
  dietaryTags: string[];
  isTopPick: boolean;
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  steps?: string[];
  items?: AiItem[];
  recommendedItem?: AiItem | null;
}

interface CartItem {
  id: number;
  name: string;
  price: number;
  qty: number;
}

const QUICK_PROMPTS = [
  "Do you have any chicken dishes?",
  "Is the chicken gluten-free?",
  "Any vegetarian options?",
  "What do you recommend?",
];

function parseTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function GuestExperience({
  tableId,
  initialRef,
}: {
  tableId: string;
  initialRef?: string;
}) {
  const [step, setStep] = useState<Step>("offer");
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [guest, setGuest] = useState<Guest | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);

  // Capture form
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [formError, setFormError] = useState("");
  const [submittingForm, setSubmittingForm] = useState(false);

  // AI Menu & Cart
  const [chatHistory, setChatHistory] = useState<ChatEntry[]>([]);
  const [question, setQuestion] = useState("");
  const [askingAi, setAskingAi] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [placingOrder, setPlacingOrder] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const msgCounterRef = useRef(0);
  const [mountedAtMs] = useState(() => Date.now());

  // Review
  const [rating, setRating] = useState(0);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPosted, setReviewPosted] = useState(false);
  const [postingReview, setPostingReview] = useState(false);

  // Referral share
  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        await fetch("/api/tables", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "scan", id: tableId }),
        });

        const res = await fetch("/api/state");
        const data = await res.json();
        if (!active) return;

        setSettings(data.settings || {});
        setMenuItems((data.menuItems || []).filter((m: MenuItem) => m.available === 1));

        // Restore session unless visiting via a fresh referral link
        if (!initialRef) {
          const saved = localStorage.getItem("bella_casa_guest_session");
          if (saved) {
            try {
              const parsed = JSON.parse(saved) as { guestId: number };
              const foundGuest = (data.guests || []).find(
                (g: Guest & { rewards?: Reward[] }) => g.id === parsed.guestId
              );
              if (foundGuest) {
                setGuest(foundGuest);
                setReward(foundGuest.rewards?.[0] || null);
              }
            } catch {
              // ignore corrupt session
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [tableId, initialRef]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, askingAi]);

  const restaurantName = settings.restaurant_name || "Bella Casa";
  const validityDays = Number(settings.reward_validity_days || "14");
  const firstName = guest?.name.split(/\s+/)[0] || "Guest";

  const groupedMenu = useMemo(() => {
    const order = ["Starters", "Mains", "Desserts", "Drinks"];
    const map = new Map<string, MenuItem[]>();
    for (const cat of order) map.set(cat, []);
    for (const item of menuItems) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [menuItems]);

  const cartCount = cart.reduce((acc, c) => acc + c.qty, 0);
  const cartTotal = cart.reduce((acc, c) => acc + c.price * c.qty, 0);

  const daysRemaining = useMemo(() => {
    if (!reward) return validityDays;
    const diff = Math.ceil(
      (new Date(reward.expires_at).getTime() - mountedAtMs) / (1000 * 60 * 60 * 24)
    );
    return Math.max(0, Math.min(validityDays, diff));
  }, [reward, validityDays, mountedAtMs]);

  function handleAutofillMary() {
    setName("Mary Johnson");
    setPhone("(555) 014-2290");
    setEmail("mary@email.com");
    setBirthday("1994-06-14");
    setFormError("");
  }

  async function handleClaimReward(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!name.trim() || !phone.trim() || !email.trim() || !birthday.trim()) {
      setFormError("Please complete all four fields to unlock your reward.");
      return;
    }

    setSubmittingForm(true);
    try {
      const res = await fetch("/api/guests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          email,
          birthday,
          tableId,
          referredBy: initialRef || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Could not save your reward.");
        return;
      }

      setGuest(data.guest);
      setReward(data.reward);
      localStorage.setItem(
        "bella_casa_guest_session",
        JSON.stringify({ guestId: data.guest.id })
      );
      setStep("reward");
    } finally {
      setSubmittingForm(false);
    }
  }

  function addToCart(item: { id: number; name: string; price: number }) {
    setCart((prev) => {
      const existing = prev.find((c) => c.id === item.id);
      if (existing) {
        return prev.map((c) => (c.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      }
      return [...prev, { ...item, qty: 1 }];
    });
  }

  async function handleAskAi(promptText?: string) {
    const q = (promptText ?? question).trim();
    if (!q || askingAi) return;

    msgCounterRef.current += 1;
    const userId = `u-${msgCounterRef.current}`;
    const userEntry: ChatEntry = {
      id: userId,
      role: "user",
      text: q,
    };
    const nextHistory = [...chatHistory, userEntry];
    setChatHistory(nextHistory);
    if (!promptText) setQuestion("");
    setAskingAi(true);

    try {
      const res = await fetch("/api/ai-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: q,
          history: nextHistory.map((h) => ({ role: h.role, text: h.text })),
        }),
      });
      const data = await res.json();
      msgCounterRef.current += 1;
      setChatHistory((prev) => [
        ...prev,
        {
          id: `a-${msgCounterRef.current}`,
          role: "assistant",
          text: data.answer,
          steps: data.steps || [],
          items: data.items || [],
          recommendedItem: data.recommendedItem || null,
        },
      ]);
    } finally {
      setAskingAi(false);
    }
  }

  async function handlePlaceOrder() {
    if (cart.length === 0 || placingOrder) return;
    setPlacingOrder(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId,
          guestId: guest?.id ?? null,
          items: cart,
          total: cartTotal,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.guest) setGuest(data.guest);
        setCart([]);
        setStep("order_success");
      }
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handleSubmitReview() {
    if (rating === 0 || postingReview) return;
    setPostingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestId: guest?.id ?? null,
          guestName: guest?.name ?? "Table Guest",
          tableId,
          rating,
          comment:
            reviewComment.trim() ||
            (rating >= 4
              ? "Great food, and the AI menu made ordering so easy!"
              : "Would love to share feedback with the manager."),
          postedToGoogle: rating >= 4,
        }),
      });
      if (res.ok) {
        setReviewPosted(true);
        if (guest && rating >= 4) {
          setGuest({ ...guest, loyalty_points: guest.loyalty_points + 10 });
        }
      }
    } finally {
      setPostingReview(false);
    }
  }

  function handleResetGuest() {
    localStorage.removeItem("bella_casa_guest_session");
    setGuest(null);
    setReward(null);
    setName("");
    setPhone("");
    setEmail("");
    setBirthday("");
    setChatHistory([]);
    setCart([]);
    setRating(0);
    setReviewComment("");
    setReviewPosted(false);
    setStep("offer");
  }

  async function handleCopyReferral() {
    if (!guest) return;
    const url = `${window.location.origin}/table/${encodeURIComponent(tableId)}?ref=${encodeURIComponent(guest.referral_code)}`;
    await navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] rounded-[36px] border border-white/15 bg-[#0b0b12] p-8 text-center violet-glow">
          <p className="text-sm font-medium text-zinc-400">Loading {restaurantName}...</p>
          <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-violet-500" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-3 sm:p-6">
      {/* Top Demo Navigation */}
      <div className="mb-4 flex w-full max-w-[430px] flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 hover:bg-white/10 hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Hub
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href={guest ? `/inbox?guestId=${guest.id}` : "/inbox"}
            className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-violet-200 hover:bg-violet-500/20 transition"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            SMS Inbox
          </Link>
          <Link
            href="/admin"
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 hover:bg-white/10 hover:text-white transition"
          >
            Admin
          </Link>
          <button
            onClick={handleResetGuest}
            title="Start fresh guest scan"
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-1.5 hover:bg-white/10 hover:text-white transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Phone Shell */}
      <div className="relative flex h-[790px] max-h-[88vh] w-full max-w-[430px] flex-col overflow-hidden rounded-[40px] border border-white/20 bg-[#090910] shadow-[0_0_60px_-15px_rgba(139,92,246,0.45)]">
        {/* Dynamic Island */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="h-5 w-28 rounded-full bg-black border border-white/10" />
        </div>

        {/* App Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div>
            <div className="text-base font-semibold tracking-tight text-white">{restaurantName}</div>
            <div className="text-[11px] text-zinc-400">
              Table {tableId}
              {initialRef ? ` · Invited via ${initialRef}` : ""}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!guest && step === "menu" && (
              <button
                onClick={() => setStep("offer")}
                className="rounded-full border border-violet-400/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25"
              >
                Free Gift
              </button>
            )}
            <button
              onClick={() => setStep("menu")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                step === "menu"
                  ? "bg-violet-500/25 text-violet-200 border border-violet-400/50"
                  : "bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10"
              }`}
            >
              AI MENU
              <Sparkles className="h-3 w-3 text-violet-300" />
            </button>
            {guest && (
              <button
                onClick={() => setStep("pass")}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  step === "pass"
                    ? "bg-violet-500/25 text-violet-200 border border-violet-400/50"
                    : "bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10"
                }`}
              >
                <Ticket className="h-3 w-3" />
                PASS
              </button>
            )}
            <button
              onClick={() => setStep("review")}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                step === "review"
                  ? "bg-violet-500/25 text-violet-200 border border-violet-400/50"
                  : "bg-white/5 text-zinc-300 border border-white/10 hover:bg-white/10"
              }`}
            >
              <Star className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {/* STEP 1: WELCOME OFFER GATE */}
          {step === "offer" && (
            <div className="flex h-full flex-col justify-center">
              <div className="violet-card violet-glow rounded-3xl p-6 text-center">
                <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-400/40 bg-violet-500/15 text-violet-300">
                  <Gift className="h-7 w-7" />
                </div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-300">
                  {settings.welcome_offer_badge || "A GIFT BEFORE YOU ORDER"}
                </p>
                <h1 className="mt-3 text-2xl font-bold leading-snug text-white">
                  Would you like a{" "}
                  <span className="text-violet-300">
                    {settings.welcome_offer_reward || "FREE APPETIZER"}
                  </span>{" "}
                  on your next visit?
                </h1>
                {initialRef && (
                  <p className="mt-2 text-xs text-emerald-300">
                    Referral code <span className="font-mono font-semibold">{initialRef}</span> applied!
                  </p>
                )}

                <div className="mt-7 space-y-2.5">
                  <button
                    onClick={() => setStep("capture")}
                    className="w-full rounded-full bg-white py-3 text-sm font-semibold text-zinc-950 shadow-lg shadow-violet-500/20 hover:bg-violet-100 transition cursor-pointer"
                  >
                    Yes, please!
                  </button>
                  <button
                    onClick={() => setStep("menu")}
                    className="w-full rounded-full border border-white/15 bg-white/5 py-2.5 text-sm font-medium text-zinc-300 hover:bg-white/10 transition cursor-pointer"
                  >
                    Maybe later
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: 4-DETAIL CAPTURE */}
          {step === "capture" && (
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-2xl font-bold text-white">Claim your reward</h2>
                  <p className="mt-1 text-sm text-zinc-400">Tell us a little about you.</p>
                </div>
                <button
                  type="button"
                  onClick={handleAutofillMary}
                  className="rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-1 text-[11px] font-medium text-violet-200 hover:bg-violet-500/25 transition cursor-pointer"
                >
                  Fill Mary Demo
                </button>
              </div>

              <form onSubmit={handleClaimReward} className="mt-5 space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Name
                  </label>
                  <input
                    type="text"
                    placeholder="Mary Johnson"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-violet-500/35 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="(555) 014-2290"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Email
                  </label>
                  <input
                    type="email"
                    placeholder="mary@email.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    Birthday
                  </label>
                  <input
                    type="date"
                    value={birthday}
                    onChange={(e) => setBirthday(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-white/15 bg-white/[0.04] px-4 py-3 text-sm text-white focus:border-violet-400 focus:outline-none"
                  />
                </div>

                {formError && <p className="text-xs text-rose-400">{formError}</p>}

                <button
                  type="submit"
                  disabled={submittingForm}
                  className="mt-2 w-full rounded-full bg-white py-3.5 text-sm font-semibold text-zinc-950 shadow-lg shadow-violet-500/20 hover:bg-violet-100 disabled:opacity-60 transition cursor-pointer"
                >
                  {submittingForm ? "Generating your code..." : "Get my reward"}
                </button>
              </form>
            </div>
          )}

          {/* STEP 3: UNIQUE 14-DAY REWARD CARD */}
          {step === "reward" && reward && (
            <div className="flex h-full flex-col justify-center">
              <p className="text-center text-sm font-medium text-zinc-300">Your reward is ready</p>

              <div className="violet-card violet-glow mt-4 rounded-3xl p-6 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border-2 border-violet-300/60 bg-violet-500/15">
                  <div className="h-6 w-6 rounded-full border-2 border-white/80" />
                </div>

                <h2 className="mt-4 text-xl font-bold tracking-wide text-white">{reward.title}</h2>
                <p className="mt-1 text-xs text-zinc-400">{reward.subtitle}</p>

                <div className="my-5 border-t border-dashed border-white/20" />

                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
                  YOUR UNIQUE CODE
                </p>
                <div className="mt-2 font-mono text-3xl font-extrabold tracking-widest text-violet-300">
                  {reward.code}
                </div>
              </div>

              <div className="mt-6 text-center">
                <div className="flex items-baseline justify-center gap-2">
                  <span className="text-4xl font-extrabold text-white">{daysRemaining}</span>
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">
                    DAYS
                  </span>
                </div>
                <div className="mt-3 flex justify-center gap-1.5">
                  {Array.from({ length: validityDays }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-2.5 w-2.5 rounded-full ${
                        i < daysRemaining ? "bg-violet-400 shadow-[0_0_8px_#a78bfa]" : "bg-zinc-800"
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                onClick={() => setStep("menu")}
                className="mt-8 w-full rounded-full bg-white py-3.5 text-sm font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
              >
                Explore AI Menu
              </button>
            </div>
          )}

          {/* STEP 4: AI CHAT MENU */}
          {step === "menu" && (
            <div className="space-y-6 pb-4">
              <div>
                <h1 className="text-2xl font-bold text-white">Our Menu</h1>
                <p className="text-xs text-zinc-400">Browse, or just ask me anything.</p>
              </div>

              {/* Quick AI Prompt Chips */}
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((qp) => (
                  <button
                    key={qp}
                    onClick={() => handleAskAi(qp)}
                    className="rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[11px] text-violet-200 hover:bg-violet-500/20 transition cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>

              {/* AI Chat Conversation Thread */}
              {chatHistory.length > 0 && (
                <div className="space-y-4 rounded-2xl border border-violet-500/25 bg-[#0e0e18] p-3.5">
                  {chatHistory.map((entry) =>
                    entry.role === "user" ? (
                      <div key={entry.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-white/15 bg-white/10 px-3.5 py-2 text-xs text-white">
                          {entry.text}
                        </div>
                      </div>
                    ) : (
                      <div key={entry.id} className="space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-300">
                          <Sparkles className="h-3.5 w-3.5" />
                          {restaurantName.split(" ")[0]} AI
                        </div>

                        {entry.steps && entry.steps.length > 0 && (
                          <div className="space-y-1 text-[11px] text-zinc-400">
                            {entry.steps.map((s) => (
                              <div key={s} className="flex items-center gap-1.5">
                                <Check className="h-3 w-3 text-violet-400" />
                                <span>{s}</span>
                              </div>
                            ))}
                          </div>
                        )}

                        <p className="text-xs leading-relaxed text-zinc-100">{entry.text}</p>

                        {entry.items && entry.items.length > 0 && (
                          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-black/30">
                            {entry.items.map((item) => (
                              <div
                                key={item.id}
                                className="flex items-center justify-between gap-3 px-3 py-2.5"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-semibold text-white">
                                      {item.name}
                                    </span>
                                    {item.dietaryTags.includes("gluten-free") && (
                                      <span className="rounded bg-violet-500/25 px-1.5 py-0.5 text-[9px] font-bold text-violet-200">
                                        GF
                                      </span>
                                    )}
                                  </div>
                                  <p className="truncate text-[11px] text-zinc-400">
                                    {item.description}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-xs font-semibold text-white">
                                    ${item.price}
                                  </span>
                                  <button
                                    onClick={() => addToCart(item)}
                                    className="flex h-6 w-6 items-center justify-center rounded-full border border-white/20 text-zinc-200 hover:border-violet-400 hover:bg-violet-500/20 cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {entry.recommendedItem && (
                          <div className="relative rounded-2xl border border-violet-400/50 bg-violet-500/10 p-3">
                            <span className="absolute -top-2.5 right-3 rounded-full bg-violet-500 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                              TOP PICK
                            </span>
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <span className="text-sm font-bold text-white">
                                    {entry.recommendedItem.name}
                                  </span>
                                  {entry.recommendedItem.dietaryTags.includes("gluten-free") && (
                                    <span className="rounded bg-violet-500/30 px-1.5 py-0.5 text-[10px] font-bold text-violet-200">
                                      GF
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-zinc-300">
                                  {entry.recommendedItem.description}
                                </p>
                              </div>
                              <span className="text-sm font-bold text-white">
                                ${entry.recommendedItem.price}
                              </span>
                            </div>
                            <button
                              onClick={() => addToCart(entry.recommendedItem!)}
                              className="mt-3 w-full rounded-xl bg-white py-2 text-xs font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
                            >
                              Add to order
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  )}

                  {askingAi && (
                    <div className="flex items-center gap-2 text-xs text-violet-300">
                      <Sparkles className="h-3.5 w-3.5 animate-spin" />
                      Checking menu & allergen details...
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>
              )}

              {/* Categorized Full Menu */}
              {groupedMenu.map(([category, items]) => (
                <div key={category}>
                  <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                    {category}
                  </h3>
                  <div className="divide-y divide-white/10 border-t border-white/10">
                    {items.map((item) => {
                      const tags = parseTags(item.dietary_tags);
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-medium text-white">{item.name}</span>
                              {tags.includes("gluten-free") && (
                                <span className="rounded bg-violet-500/20 px-1.5 py-0.5 text-[9px] font-bold text-violet-300">
                                  GF
                                </span>
                              )}
                              {tags.includes("vegetarian") && (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                                  V
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400">{item.description}</p>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="text-sm font-semibold text-white">
                              ${item.price}
                            </span>
                            <button
                              onClick={() => addToCart(item)}
                              aria-label={`Add ${item.name}`}
                              className="flex h-7 w-7 items-center justify-center rounded-full border border-white/20 text-zinc-200 hover:border-violet-400 hover:bg-violet-500/20 transition cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STEP 5: ORDER CONFIRMATION */}
          {step === "order_success" && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-violet-400 bg-violet-500/15 text-violet-300 violet-glow">
                <Check className="h-10 w-10" />
              </div>
              <h2 className="mt-6 text-2xl font-bold text-white">Order Placed!</h2>
              <p className="mt-2 max-w-[260px] text-sm text-zinc-400">
                Your kitchen ticket for Table {tableId} is being prepared.
                {guest ? " (+15 loyalty points earned!)" : ""}
              </p>

              <div className="mt-8 w-full space-y-2.5">
                <button
                  onClick={() => setStep("review")}
                  className="w-full rounded-full bg-white py-3 text-sm font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
                >
                  After your meal · Leave feedback
                </button>
                <button
                  onClick={() => setStep("menu")}
                  className="w-full rounded-full border border-white/15 bg-white/5 py-2.5 text-sm text-zinc-300 hover:bg-white/10 transition cursor-pointer"
                >
                  Back to AI Menu
                </button>
              </div>
            </div>
          )}

          {/* STEP 6: POST-MEAL FEEDBACK & GOOGLE REVIEW */}
          {step === "review" && (
            <div className="flex h-full flex-col justify-center text-center">
              <p className="text-sm text-zinc-400">Thanks for dining,</p>
              <h2 className="mt-1 text-3xl font-bold text-white">{firstName}!</h2>
              <p className="mt-3 text-base font-medium text-zinc-200">
                How was your experience?
              </p>

              <div className="mt-5 flex justify-center gap-2.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => {
                      setRating(star);
                      setReviewPosted(false);
                    }}
                    className="p-1 transition-transform hover:scale-110 cursor-pointer"
                  >
                    <Star
                      className={`h-9 w-9 ${
                        star <= rating
                          ? "fill-violet-400 text-violet-300 drop-shadow-[0_0_12px_rgba(167,139,250,0.7)]"
                          : "text-zinc-700"
                      }`}
                    />
                  </button>
                ))}
              </div>

              {rating > 0 && (
                <div className="violet-card mt-6 rounded-3xl p-5 text-left">
                  {rating >= 4 ? (
                    <div className="mb-3 flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white font-bold text-zinc-950">
                        G
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white">Share it on Google</div>
                        <div className="text-xs text-zinc-400">Help others find us</div>
                      </div>
                    </div>
                  ) : (
                    <div className="mb-3">
                      <div className="text-sm font-semibold text-white">
                        Tell our manager directly
                      </div>
                      <div className="text-xs text-zinc-400">
                        We&apos;d love to make this right immediately.
                      </div>
                    </div>
                  )}

                  <textarea
                    rows={3}
                    placeholder={
                      rating >= 4
                        ? "Great food, and the AI menu made ordering so easy!"
                        : "Let us know what we can improve..."
                    }
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="w-full rounded-2xl border border-violet-500/35 bg-black/40 p-3 text-xs text-white placeholder-zinc-500 focus:border-violet-400 focus:outline-none"
                  />

                  <button
                    onClick={handleSubmitReview}
                    disabled={postingReview || reviewPosted}
                    className={`mt-3 w-full rounded-full py-2.5 text-xs font-semibold transition cursor-pointer ${
                      reviewPosted
                        ? "bg-violet-500/30 text-violet-200 border border-violet-400/50"
                        : "bg-white text-zinc-950 hover:bg-violet-100"
                    }`}
                  >
                    {reviewPosted
                      ? "✓ Posted"
                      : rating >= 4
                        ? "Post review (+10 pts)"
                        : "Send private feedback"}
                  </button>

                  {reviewPosted && rating >= 4 && settings.google_review_url && (
                    <a
                      href={settings.google_review_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 block text-center text-[11px] text-violet-300 underline"
                    >
                      Open Google Maps Review Page →
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* STEP 7: LOYALTY PASS & REFERRAL LOOP */}
          {step === "pass" && guest && (
            <div className="space-y-4">
              <div className="violet-card rounded-3xl p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-zinc-400">Loyalty Member</div>
                    <div className="text-lg font-bold text-white">{guest.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-violet-300">
                      Points
                    </div>
                    <div className="text-2xl font-extrabold text-white">
                      {guest.loyalty_points}
                    </div>
                  </div>
                </div>

                {reward && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">{reward.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          reward.status === "active"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-violet-500/20 text-violet-300"
                        }`}
                      >
                        {reward.status}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-lg font-bold text-violet-300">
                      {reward.code}
                    </div>
                  </div>
                )}
              </div>

              {/* Bring a friend card */}
              <div className="violet-card violet-glow rounded-3xl p-5 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-violet-400/40 bg-violet-500/15 text-violet-300">
                  <Users className="h-5 w-5" />
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-violet-300">
                  BRING A FRIEND
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-white">SPECIAL DISCOUNT</h3>
                <p className="text-xs text-zinc-400">
                  {settings.referral_offer_text || "for you both"}
                </p>
                <p className="mt-2 font-mono text-xs text-violet-300">{guest.referral_code}</p>

                <div className="mt-4 space-y-2">
                  <button
                    onClick={handleCopyReferral}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white py-2.5 text-xs font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
                  >
                    {copiedShare ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Shared! Link copied
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        Share with a friend
                      </>
                    )}
                  </button>
                  <Link
                    href={`/table/${encodeURIComponent(tableId)}?ref=${encodeURIComponent(guest.referral_code)}`}
                    onClick={() => localStorage.removeItem("bella_casa_guest_session")}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/5 py-2 text-[11px] text-zinc-300 hover:bg-white/10 transition"
                  >
                    <Copy className="h-3 w-3" />
                    Simulate Friend Visiting via Link →
                  </Link>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Sticky Bar (Cart + Ask AI Input) when on Menu */}
        {step === "menu" && (
          <div className="border-t border-white/10 bg-[#0b0b12]/95 px-4 py-3 space-y-2.5 backdrop-blur">
            {cartCount > 0 && (
              <div className="flex items-center justify-between rounded-2xl border border-violet-400/40 bg-violet-500/15 px-3.5 py-2">
                <div className="flex items-center gap-2">
                  <UtensilsCrossed className="h-4 w-4 text-violet-300" />
                  <div>
                    <div className="text-[11px] text-zinc-300">
                      {cartCount} item{cartCount > 1 ? "s" : ""}
                    </div>
                    <div className="text-sm font-bold text-white">${cartTotal.toFixed(2)}</div>
                  </div>
                </div>
                <button
                  onClick={handlePlaceOrder}
                  disabled={placingOrder}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-violet-100 transition cursor-pointer"
                >
                  {placingOrder ? "Placing..." : "Place order"}
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskAi();
              }}
              className="flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 focus-within:border-violet-400/60"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-violet-300" />
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about the menu..."
                className="flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={askingAi || !question.trim()}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-zinc-950 disabled:opacity-40 cursor-pointer"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

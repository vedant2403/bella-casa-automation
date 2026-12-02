"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Gift,
  MessageSquare,
  RefreshCw,
  Share2,
  Sparkles,
  Users,
} from "lucide-react";

interface Guest {
  id: number;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  loyalty_points: number;
  referral_code: string;
}

interface Message {
  id: number;
  guest_id: number;
  channel: string;
  trigger_type: string;
  body: string;
  card_title: string | null;
  card_subtitle: string | null;
  card_code: string | null;
  card_days_left: number | null;
  delivery_status: string;
  created_at: string;
}

function InboxContent() {
  const searchParams = useSearchParams();
  const initialGuestId = Number(searchParams.get("guestId") || "0");

  const [guests, setGuests] = useState<Guest[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [restaurantName, setRestaurantName] = useState("Bella Casa");
  const [selectedGuestId, setSelectedGuestId] = useState<number>(initialGuestId);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  async function fetchInboxData(initialSelect: boolean) {
    const res = await fetch("/api/state");
    const data = await res.json();
    setGuests(data.guests || []);
    setMessages(data.messages || []);
    setRestaurantName(data.settings?.restaurant_name || "Bella Casa");
    if (initialSelect && !selectedGuestId && data.guests?.length > 0) {
      setSelectedGuestId(data.guests[0].id);
    }
    setLoading(false);
  }

  async function loadData() {
    setLoading(true);
    try {
      await fetchInboxData(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    fetch("/api/state")
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setGuests(data.guests || []);
        setMessages(data.messages || []);
        setRestaurantName(data.settings?.restaurant_name || "Bella Casa");
        if (initialGuestId === 0 && data.guests?.length > 0) {
          setSelectedGuestId(data.guests[0].id);
        }
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialGuestId]);

  const activeGuest = useMemo(
    () => guests.find((g) => g.id === selectedGuestId) ?? guests[0] ?? null,
    [guests, selectedGuestId]
  );

  const guestMessages = useMemo(
    () => (activeGuest ? messages.filter((m) => m.guest_id === activeGuest.id) : []),
    [messages, activeGuest]
  );

  async function handleShareReferral(msgId: number, referralCode: string) {
    const url = `${window.location.origin}/table/1?ref=${encodeURIComponent(referralCode)}`;
    await navigator.clipboard.writeText(url);
    setCopiedId(msgId);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="min-h-screen p-4 sm:p-8">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Hub
            </Link>
            <div>
              <h1 className="text-xl font-bold text-white">Simulated Guest SMS Inbox</h1>
              <p className="text-xs text-zinc-400">
                Real-time automated follow-ups (Welcome, 7-day Birthday, 7-day Expiry, Referrals)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadData}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-white/10 transition cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link
              href="/admin"
              className="rounded-full bg-violet-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition"
            >
              Open Automation Console
            </Link>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-[280px_1fr]">
          {/* Guest Selector */}
          <div className="violet-card rounded-3xl p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <MessageSquare className="h-3.5 w-3.5 text-violet-300" />
              Guest Threads ({guests.length})
            </div>
            <div className="space-y-2">
              {guests.map((g) => {
                const count = messages.filter((m) => m.guest_id === g.id).length;
                const isSelected = activeGuest?.id === g.id;
                return (
                  <button
                    key={g.id}
                    onClick={() => setSelectedGuestId(g.id)}
                    className={`w-full rounded-2xl border p-3 text-left transition cursor-pointer ${
                      isSelected
                        ? "border-violet-400/60 bg-violet-500/15"
                        : "border-white/10 bg-white/[0.02] hover:bg-white/[0.06]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-white">{g.name}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-zinc-300">
                        {count}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-400">{g.phone}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Phone SMS View */}
          <div className="flex justify-center">
            <div className="flex h-[700px] w-full max-w-[410px] flex-col overflow-hidden rounded-[40px] border border-white/20 bg-[#090910] shadow-[0_0_60px_-15px_rgba(139,92,246,0.4)]">
              <div className="flex justify-center pt-3 pb-1">
                <div className="h-5 w-28 rounded-full bg-black border border-white/10" />
              </div>

              <div className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-violet-400/40 bg-violet-500/20 text-sm font-bold text-white">
                  {restaurantName[0] || "B"}
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">{restaurantName}</div>
                  <div className="text-[11px] text-zinc-400">
                    Text Message · To {activeGuest ? activeGuest.name : "Guest"}
                  </div>
                </div>
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
                {guestMessages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
                    <Sparkles className="mb-2 h-6 w-6 text-violet-400/60" />
                    No messages yet for this guest. Trigger automations in the Admin Console!
                  </div>
                ) : (
                  guestMessages.map((m) => (
                    <div key={m.id} className="space-y-2">
                      <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-zinc-800/90 px-3.5 py-2.5 text-xs leading-relaxed text-zinc-100">
                        {m.body}
                      </div>

                      {m.card_title && (
                        <div className="max-w-[88%] rounded-2xl border border-violet-400/45 bg-violet-500/10 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              {m.trigger_type === "referral_offer" ? (
                                <Users className="h-4 w-4 text-violet-300" />
                              ) : (
                                <Gift className="h-4 w-4 text-violet-300" />
                              )}
                              <span className="text-xs font-bold tracking-wide text-white">
                                {m.card_title}
                              </span>
                            </div>
                            {m.card_days_left !== null && (
                              <span className="rounded-full bg-violet-500/25 px-2 py-0.5 text-[10px] font-bold text-violet-200">
                                {m.card_days_left} DAYS LEFT
                              </span>
                            )}
                          </div>
                          {m.card_subtitle && (
                            <div className="mt-1 text-[11px] text-zinc-300">{m.card_subtitle}</div>
                          )}
                          {m.card_code && (
                            <div className="mt-2 font-mono text-sm font-bold tracking-wider text-violet-300">
                              {m.card_code}
                            </div>
                          )}
                          {m.trigger_type === "referral_offer" && activeGuest && (
                            <button
                              onClick={() => handleShareReferral(m.id, activeGuest.referral_code)}
                              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-white py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-violet-100 cursor-pointer"
                            >
                              {copiedId === m.id ? (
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
                          )}
                        </div>
                      )}

                      <div className="text-[10px] text-zinc-500">
                        {m.trigger_type.replaceAll("_", " ")} ·{" "}
                        {m.delivery_status === "sent_twilio" ? "Sent via Twilio" : "Simulated SMS"}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="border-t border-white/10 px-4 py-3 text-center text-[11px] text-zinc-500">
                Automated SMS Engine · {restaurantName}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function InboxPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-zinc-400">
          Loading SMS Inbox...
        </div>
      }
    >
      <InboxContent />
    </Suspense>
  );
}

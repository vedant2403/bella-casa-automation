"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Gift,
  LayoutDashboard,
  MessageSquare,
  QrCode,
  Sparkles,
  Star,
  Users,
} from "lucide-react";

export default function HomePage() {
  const [qrUrl, setQrUrl] = useState<string>("");
  const [stats, setStats] = useState<{
    totalGuests: number;
    activeRewards: number;
    messagesSent: number;
  } | null>(null);

  useEffect(() => {
    const target = `${window.location.origin}/table/1`;
    fetch(`/api/qr?tableId=1&url=${encodeURIComponent(target)}`)
      .then((r) => r.json())
      .then((d) => setQrUrl(d.dataUrl))
      .catch(() => {});

    fetch("/api/state")
      .then((r) => r.json())
      .then((d) => setStats(d.stats))
      .catch(() => {});
  }, []);

  return (
    <main className="min-h-screen px-4 py-12 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-10">
        {/* Hero */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-white">
            RESTAURANT AUTOMATION SYSTEM
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
            One Scan. <span className="text-violet-300">A Customer For Life.</span>
          </h1>
          <p className="mx-auto max-w-2xl text-sm leading-relaxed text-zinc-400">
            Turn every table QR scan into a captured guest profile, a 14-day unique reward code,
            an AI allergen-aware menu, Google reviews, automated birthday &amp; 7-day reminders,
            loyalty points, and viral friend referrals.
          </p>
        </div>

        {/* Main Launcher Grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {/* Card 1: Table QR Experience */}
          <div className="violet-card violet-glow flex flex-col justify-between rounded-3xl p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <QrCode className="h-4 w-4" />
                  Table 1 QR
                </span>
                <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-violet-200">
                  Guest View
                </span>
              </div>

              <div className="my-5 flex justify-center">
                {qrUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrUrl}
                    alt="Bella Casa Table 1 QR Code"
                    className="h-40 w-40 rounded-2xl border border-violet-400/40 p-1 bg-[#0b0b12]"
                  />
                ) : (
                  <div className="h-40 w-40 animate-pulse rounded-2xl bg-white/5" />
                )}
              </div>

              <h2 className="text-lg font-bold text-white">Scan or Launch Guest Flow</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Experience the welcome gift gate, 4-field capture, unique 14-day code, AI chat menu,
                and post-meal Google review prompt.
              </p>
            </div>

            <Link
              href="/table/1"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-semibold text-zinc-950 hover:bg-violet-100 transition"
            >
              Open Table 1 Experience
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Card 2: Owner & Staff Dashboard */}
          <div className="violet-card flex flex-col justify-between rounded-3xl p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <LayoutDashboard className="h-4 w-4" />
                  Admin &amp; POS
                </span>
                {stats && (
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-zinc-300">
                    {stats.totalGuests} guests
                  </span>
                )}
              </div>

              <h2 className="mt-5 text-lg font-bold text-white">Owner &amp; Staff Console</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Generate printable QR codes for every table, redeem guest reward codes (+50 points),
                manage the AI menu &amp; allergens, and run time-simulated automation triggers.
              </p>

              <div className="mt-5 space-y-2 text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <Gift className="h-3.5 w-3.5 text-violet-300" />
                  Redeem codes &amp; award loyalty points
                </div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                  Manage menu items &amp; dietary tags
                </div>
                <div className="flex items-center gap-2">
                  <Star className="h-3.5 w-3.5 text-violet-300" />
                  Track live table orders &amp; reviews
                </div>
              </div>
            </div>

            <Link
              href="/admin"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/20 bg-white/10 py-3 text-xs font-semibold text-white hover:bg-white/15 transition"
            >
              Open Owner Dashboard
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Card 3: Automated SMS Inbox */}
          <div className="violet-card flex flex-col justify-between rounded-3xl p-6">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <MessageSquare className="h-4 w-4" />
                  Follow-Up Engine
                </span>
                {stats && (
                  <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-violet-200">
                    {stats.messagesSent} texts
                  </span>
                )}
              </div>

              <h2 className="mt-5 text-lg font-bold text-white">Simulated Guest SMS Inbox</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                Inspect every automated message sent by Bella Casa: welcome codes, 7-day-before
                birthday gifts, Day-7 unredeemed reminders, and Bring-a-Friend referrals.
              </p>

              <div className="mt-5 space-y-2 text-xs text-zinc-300">
                <div className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-violet-300" />
                  Bring-a-Friend viral referral cards
                </div>
                <div className="flex items-center gap-2">
                  <Gift className="h-3.5 w-3.5 text-violet-300" />
                  7-day birthday &amp; expiry reminders
                </div>
              </div>
            </div>

            <Link
              href="/inbox"
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full border border-violet-400/40 bg-violet-500/15 py-3 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 transition"
            >
              Open Guest SMS Inbox
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* 7-Step Cycle Strip */}
        <div className="violet-card rounded-3xl p-5">
          <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-7">
            {[
              "1. Scan QR",
              "2. Welcome Offer",
              "3. 4-Field Capture",
              "4. AI Menu & Order",
              "5. Google Review",
              "6. 7-Day Reminders",
              "7. Friend Referral",
            ].map((stage) => (
              <div
                key={stage}
                className="rounded-2xl border border-white/10 bg-black/40 px-2 py-2.5 text-[11px] font-semibold text-zinc-200"
              >
                {stage}
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

import { NextResponse } from "next/server";
import { getDb, getSettingsMap, type GuestRow, type MenuItemRow, type MessageRow, type OrderRow, type ReviewRow, type RewardRow, type TableRow } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const settings = getSettingsMap(db);
  const tables = db.prepare("SELECT * FROM tables ORDER BY created_at ASC").all() as unknown as TableRow[];
  const menuItems = db.prepare("SELECT * FROM menu_items ORDER BY id ASC").all() as unknown as MenuItemRow[];
  const guests = db.prepare("SELECT * FROM guests ORDER BY created_at DESC").all() as unknown as GuestRow[];
  const rewards = db.prepare("SELECT * FROM rewards ORDER BY issued_at DESC").all() as unknown as RewardRow[];
  const orders = db.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 50").all() as unknown as OrderRow[];
  const reviews = db.prepare("SELECT * FROM reviews ORDER BY created_at DESC LIMIT 50").all() as unknown as ReviewRow[];
  const messages = db.prepare("SELECT * FROM messages ORDER BY created_at ASC").all() as unknown as MessageRow[];

  const rewardsByGuest = new Map<number, RewardRow[]>();
  for (const r of rewards) {
    const list = rewardsByGuest.get(r.guest_id) ?? [];
    list.push(r);
    rewardsByGuest.set(r.guest_id, list);
  }

  const enrichedGuests = guests.map((g) => ({
    ...g,
    rewards: rewardsByGuest.get(g.id) ?? [],
  }));

  const avgRatingRow = db
    .prepare("SELECT AVG(rating) as avg_rating, COUNT(*) as total FROM reviews")
    .get() as { avg_rating: number | null; total: number };

  const stats = {
    totalGuests: guests.length,
    activeRewards: rewards.filter((r) => r.status === "active").length,
    redeemedRewards: rewards.filter((r) => r.status === "redeemed").length,
    totalOrders: orders.length,
    totalRevenue: orders.reduce((acc, o) => acc + Number(o.total || 0), 0),
    avgRating: avgRatingRow.avg_rating ? Number(avgRatingRow.avg_rating.toFixed(1)) : 5.0,
    totalReviews: avgRatingRow.total,
    googleReviews: reviews.filter((r) => r.posted_to_google === 1).length,
    messagesSent: messages.length,
    referralsConverted: guests.filter((g) => Boolean(g.referred_by)).length,
  };

  return NextResponse.json({
    settings,
    tables,
    menuItems,
    guests: enrichedGuests,
    rewards,
    orders,
    reviews,
    messages,
    stats,
  });
}

export async function PATCH(request: Request) {
  const db = getDb();
  const body = (await request.json()) as Record<string, string | number>;
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );

  for (const [k, v] of Object.entries(body)) {
    upsert.run(k, String(v));
  }

  return NextResponse.json({ settings: getSettingsMap(db) });
}

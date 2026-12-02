import { NextResponse } from "next/server";
import { dispatchSmsMessage } from "@/lib/automations";
import { getDb, getSettingsMap, type GuestRow, type RewardRow } from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as { code?: string };
  const code = (body.code || "").trim().toUpperCase();

  if (!code) {
    return NextResponse.json({ error: "Reward code is required." }, { status: 400 });
  }

  const reward = db.prepare("SELECT * FROM rewards WHERE upper(code) = ?").get(code) as RewardRow | undefined;
  if (!reward) {
    return NextResponse.json({ error: `Code "${code}" was not found.` }, { status: 404 });
  }
  if (reward.status === "redeemed") {
    return NextResponse.json({ error: `Code "${code}" has already been redeemed.` }, { status: 409 });
  }
  if (reward.status === "expired" || new Date(reward.expires_at).getTime() < Date.now()) {
    db.prepare("UPDATE rewards SET status = 'expired' WHERE id = ?").run(reward.id);
    return NextResponse.json({ error: `Code "${code}" has expired.` }, { status: 410 });
  }

  const settings = getSettingsMap(db);
  const pointsEarned = Math.max(10, Number(settings.loyalty_points_per_redemption || "50"));
  const restaurantName = settings.restaurant_name || "Bella Casa";
  const referralOfferText =
    settings.referral_offer_text || "Bring a friend and enjoy a special discount together";

  const nowIso = new Date().toISOString();
  db.prepare("UPDATE rewards SET status = 'redeemed', redeemed_at = ? WHERE id = ?").run(nowIso, reward.id);
  db.prepare("UPDATE guests SET loyalty_points = loyalty_points + ?, visits = visits + 1 WHERE id = ?").run(
    pointsEarned,
    reward.guest_id
  );

  const guest = db.prepare("SELECT * FROM guests WHERE id = ?").get(reward.guest_id) as GuestRow;
  const updatedReward = db.prepare("SELECT * FROM rewards WHERE id = ?").get(reward.id) as RewardRow;
  const firstName = guest.name.split(/\s+/)[0] || guest.name;

  await dispatchSmsMessage(db, {
    guestId: guest.id,
    phone: guest.phone,
    triggerType: "referral_offer",
    body: `Thanks for redeeming your ${reward.title.toLowerCase()}, ${firstName}! You earned +${pointsEarned} loyalty points. ${referralOfferText} at ${restaurantName}!`,
    cardTitle: "SPECIAL DISCOUNT",
    cardSubtitle: "Bring a friend · Share together",
    cardCode: guest.referral_code,
    cardDaysLeft: 14,
  });

  return NextResponse.json({
    ok: true,
    reward: updatedReward,
    guest,
    pointsEarned,
  });
}

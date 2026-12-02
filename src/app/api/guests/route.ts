import { NextResponse } from "next/server";
import { dispatchSmsMessage } from "@/lib/automations";
import {
  generateReferralCode,
  generateRewardCode,
  getDb,
  getSettingsMap,
  type GuestRow,
  type RewardRow,
} from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    name?: string;
    phone?: string;
    email?: string;
    birthday?: string;
    tableId?: string;
    referredBy?: string;
  };

  const name = (body.name || "").trim();
  const phone = (body.phone || "").trim();
  const email = (body.email || "").trim().toLowerCase();
  const birthday = (body.birthday || "").trim();
  const tableId = (body.tableId || "1").trim();
  const referredBy = (body.referredBy || "").trim().toUpperCase() || null;

  if (!name || !phone || !email || !birthday) {
    return NextResponse.json(
      { error: "Please fill out name, phone, email, and birthday." },
      { status: 400 }
    );
  }

  const settings = getSettingsMap(db);
  const validityDays = Math.max(1, Number(settings.reward_validity_days || "14"));
  const rewardTitle = settings.welcome_offer_reward || "FREE APPETIZER";
  const restaurantName = settings.restaurant_name || "Bella Casa";

  // Check if guest already exists by email or phone
  let guest = db
    .prepare("SELECT * FROM guests WHERE lower(email) = ? OR phone = ? LIMIT 1")
    .get(email, phone) as GuestRow | undefined;

  const now = new Date();
  const nowIso = now.toISOString();

  if (guest) {
    db.prepare("UPDATE guests SET name = ?, birthday = ?, visits = visits + 1, table_id = ? WHERE id = ?").run(
      name,
      birthday,
      tableId,
      guest.id
    );
    guest = db.prepare("SELECT * FROM guests WHERE id = ?").get(guest.id) as GuestRow;

    const existingReward = db
      .prepare("SELECT * FROM rewards WHERE guest_id = ? AND status = 'active' ORDER BY issued_at DESC LIMIT 1")
      .get(guest.id) as RewardRow | undefined;

    if (existingReward) {
      return NextResponse.json({
        guest,
        reward: existingReward,
        validityDays,
        returning: true,
      });
    }
  } else {
    let referralCode = generateReferralCode(name);
    while (db.prepare("SELECT id FROM guests WHERE referral_code = ?").get(referralCode)) {
      referralCode = generateReferralCode(name);
    }

    const result = db
      .prepare(
        `INSERT INTO guests (name, phone, email, birthday, loyalty_points, visits, referral_code, referred_by, table_id, created_at)
         VALUES (?, ?, ?, ?, 25, 1, ?, ?, ?, ?)`
      )
      .run(name, phone, email, birthday, referralCode, referredBy, tableId, nowIso);

    guest = db.prepare("SELECT * FROM guests WHERE id = ?").get(Number(result.lastInsertRowid)) as GuestRow;

    // Reward referrer if referred_by matches an existing guest
    if (referredBy) {
      const referrer = db
        .prepare("SELECT * FROM guests WHERE referral_code = ?")
        .get(referredBy) as GuestRow | undefined;
      if (referrer) {
        db.prepare("UPDATE guests SET loyalty_points = loyalty_points + 25 WHERE id = ?").run(referrer.id);
        await dispatchSmsMessage(db, {
          guestId: referrer.id,
          phone: referrer.phone,
          triggerType: "referral_bonus",
          body: `Your friend ${name.split(/\s+/)[0]} just visited ${restaurantName}! You earned +25 loyalty points.`,
          cardTitle: "+25 LOYALTY POINTS",
          cardSubtitle: "Referral bonus unlocked",
          cardCode: referrer.referral_code,
          cardDaysLeft: null,
        });
      }
    }
  }

  let rewardCode = generateRewardCode(name);
  while (db.prepare("SELECT id FROM rewards WHERE code = ?").get(rewardCode)) {
    rewardCode = generateRewardCode(name);
  }

  const expiresAt = new Date(now);
  expiresAt.setUTCDate(expiresAt.getUTCDate() + validityDays);
  const firstName = name.split(/\s+/)[0] || name;

  const rewardInsert = db
    .prepare(
      `INSERT INTO rewards (guest_id, code, title, subtitle, kind, status, issued_at, expires_at)
       VALUES (?, ?, ?, ?, 'welcome', 'active', ?, ?)`
    )
    .run(
      guest.id,
      rewardCode,
      rewardTitle,
      `for ${firstName} · next visit`,
      nowIso,
      expiresAt.toISOString()
    );

  const reward = db
    .prepare("SELECT * FROM rewards WHERE id = ?")
    .get(Number(rewardInsert.lastInsertRowid)) as RewardRow;

  await dispatchSmsMessage(db, {
    guestId: guest.id,
    phone: guest.phone,
    triggerType: "welcome",
    body: `Welcome to ${restaurantName}, ${firstName}! Your ${rewardTitle.toLowerCase()} code is ${rewardCode} (valid for ${validityDays} days).`,
    cardTitle: rewardTitle,
    cardSubtitle: `${firstName} · ${rewardCode}`,
    cardCode: rewardCode,
    cardDaysLeft: validityDays,
  });

  return NextResponse.json(
    {
      guest,
      reward,
      validityDays,
      returning: false,
    },
    { status: 201 }
  );
}

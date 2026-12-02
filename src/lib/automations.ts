import type { DatabaseSync } from "node:sqlite";
import {
  generateRewardCode,
  getSettingsMap,
  type GuestRow,
  type RewardRow,
} from "./db";

export interface DispatchMessageInput {
  guestId: number;
  phone: string;
  triggerType: string;
  body: string;
  cardTitle?: string | null;
  cardSubtitle?: string | null;
  cardCode?: string | null;
  cardDaysLeft?: number | null;
}

export async function dispatchSmsMessage(
  db: DatabaseSync,
  input: DispatchMessageInput
): Promise<{ id: number; deliveryStatus: string }> {
  let deliveryStatus = "delivered_simulated";

  const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const from = process.env.TWILIO_FROM_NUMBER?.trim();

  if (sid && token && from && input.phone) {
    try {
      const form = new URLSearchParams();
      form.set("To", input.phone);
      form.set("From", from);
      form.set("Body", input.body);

      const auth = Buffer.from(`${sid}:${token}`).toString("base64");
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      deliveryStatus = res.ok ? "sent_twilio" : "delivered_simulated";
    } catch {
      deliveryStatus = "delivered_simulated";
    }
  }

  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO messages (guest_id, channel, trigger_type, body, card_title, card_subtitle, card_code, card_days_left, delivery_status, created_at)
       VALUES (?, 'sms', ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.guestId,
      input.triggerType,
      input.body,
      input.cardTitle ?? null,
      input.cardSubtitle ?? null,
      input.cardCode ?? null,
      input.cardDaysLeft ?? null,
      deliveryStatus,
      now
    );

  return { id: Number(result.lastInsertRowid), deliveryStatus };
}

function daysUntilBirthday(birthdayStr: string, effectiveNow: Date): number | null {
  const match = birthdayStr.match(/(\d{2})-(\d{2})$/);
  if (!match) return null;
  const month = Number(match[1]) - 1;
  const day = Number(match[2]);
  if (Number.isNaN(month) || Number.isNaN(day)) return null;

  const baseMidnight = Date.UTC(
    effectiveNow.getUTCFullYear(),
    effectiveNow.getUTCMonth(),
    effectiveNow.getUTCDate()
  );
  let target = Date.UTC(effectiveNow.getUTCFullYear(), month, day);
  if (target < baseMidnight) {
    target = Date.UTC(effectiveNow.getUTCFullYear() + 1, month, day);
  }
  return Math.round((target - baseMidnight) / (1000 * 60 * 60 * 24));
}

export interface AutomationRunSummary {
  effectiveDate: string;
  dayOffset: number;
  birthdaysSent: number;
  remindersSent: number;
  expiredUpdated: number;
  logs: string[];
}

export async function runAutomationChecks(
  db: DatabaseSync,
  overrideDayOffset?: number
): Promise<AutomationRunSummary> {
  const settings = getSettingsMap(db);
  const dayOffset =
    overrideDayOffset !== undefined
      ? overrideDayOffset
      : Number(settings.simulated_day_offset || "0");

  const effectiveNow = new Date();
  effectiveNow.setUTCDate(effectiveNow.getUTCDate() + dayOffset);
  const effectiveIso = effectiveNow.toISOString();
  const restaurantName = settings.restaurant_name || "Bella Casa";

  const logs: string[] = [];
  let birthdaysSent = 0;
  let remindersSent = 0;
  let expiredUpdated = 0;

  // 1. Mark expired rewards
  const activeRewards = db
    .prepare("SELECT * FROM rewards WHERE status = 'active'")
    .all() as unknown as RewardRow[];

  for (const reward of activeRewards) {
    if (new Date(reward.expires_at).getTime() < effectiveNow.getTime()) {
      db.prepare("UPDATE rewards SET status = 'expired' WHERE id = ?").run(reward.id);
      expiredUpdated += 1;
      logs.push(`Marked reward ${reward.code} as expired.`);
    }
  }

  // 2. Birthday 7-day pre-arrival gift
  const guests = db.prepare("SELECT * FROM guests").all() as unknown as GuestRow[];
  for (const guest of guests) {
    const daysToBday = daysUntilBirthday(guest.birthday, effectiveNow);
    if (daysToBday !== null && daysToBday >= 0 && daysToBday <= 7) {
      const existingRecent = db
        .prepare(
          `SELECT id FROM messages
           WHERE guest_id = ? AND trigger_type = 'birthday_7d'
           AND julianday(?) - julianday(created_at) < 30`
        )
        .get(guest.id, effectiveIso) as { id: number } | undefined;

      if (!existingRecent) {
        const firstName = guest.name.split(/\s+/)[0] || guest.name;
        const bdayCode = generateRewardCode(`${guest.name} Bday`);
        const expiresAt = new Date(effectiveNow);
        expiresAt.setUTCDate(expiresAt.getUTCDate() + 14);

        db.prepare(
          `INSERT INTO rewards (guest_id, code, title, subtitle, kind, status, issued_at, expires_at)
           VALUES (?, ?, 'BIRTHDAY GIFT', ?, 'birthday', 'active', ?, ?)`
        ).run(
          guest.id,
          bdayCode,
          `for ${firstName} · Birthday treat`,
          effectiveIso,
          expiresAt.toISOString()
        );

        await dispatchSmsMessage(db, {
          guestId: guest.id,
          phone: guest.phone,
          triggerType: "birthday_7d",
          body: `Your birthday is coming up! We have a special gift waiting for you at ${restaurantName}.`,
          cardTitle: "BIRTHDAY GIFT",
          cardSubtitle: `${firstName} · ${bdayCode}`,
          cardCode: bdayCode,
          cardDaysLeft: 14,
        });

        birthdaysSent += 1;
        logs.push(`Sent 7-day birthday gift (${bdayCode}) to ${guest.name}.`);
      }
    }
  }

  // 3. Day-7 unredeemed reward reminder (7 days after issued, still active)
  const unreminded = db
    .prepare(
      `SELECT r.*, g.name as guest_name, g.phone as guest_phone
       FROM rewards r
       JOIN guests g ON g.id = r.guest_id
       WHERE r.status = 'active' AND r.reminder_7d_sent = 0`
    )
    .all() as unknown as Array<RewardRow & { guest_name: string; guest_phone: string }>;

  for (const r of unreminded) {
    const daysSinceIssued =
      (effectiveNow.getTime() - new Date(r.issued_at).getTime()) / (1000 * 60 * 60 * 24);
    const daysLeft = Math.max(
      1,
      Math.ceil((new Date(r.expires_at).getTime() - effectiveNow.getTime()) / (1000 * 60 * 60 * 24))
    );

    if (daysSinceIssued >= 7 && daysLeft > 0) {
      const firstName = r.guest_name.split(/\s+/)[0] || r.guest_name;
      await dispatchSmsMessage(db, {
        guestId: r.guest_id,
        phone: r.guest_phone,
        triggerType: "reward_reminder_7d",
        body: `${firstName}, we still owe you that ${r.title.toLowerCase()}! Your reward is available for another ${daysLeft} days.`,
        cardTitle: r.title,
        cardSubtitle: `${firstName} · ${r.code}`,
        cardCode: r.code,
        cardDaysLeft: daysLeft,
      });

      db.prepare("UPDATE rewards SET reminder_7d_sent = 1 WHERE id = ?").run(r.id);
      remindersSent += 1;
      logs.push(`Sent Day-7 reminder for ${r.code} to ${r.guest_name} (${daysLeft} days left).`);
    }
  }

  return {
    effectiveDate: effectiveIso,
    dayOffset,
    birthdaysSent,
    remindersSent,
    expiredUpdated,
    logs,
  };
}

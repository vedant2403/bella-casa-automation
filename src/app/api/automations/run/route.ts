import { NextResponse } from "next/server";
import { runAutomationChecks } from "@/lib/automations";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  let dayOffset: number | undefined;

  try {
    const body = (await request.json()) as { dayOffset?: number; persistOffset?: boolean };
    if (typeof body.dayOffset === "number" && Number.isFinite(body.dayOffset)) {
      dayOffset = body.dayOffset;
      if (body.persistOffset !== false) {
        db.prepare(
          "INSERT INTO settings (key, value) VALUES ('simulated_day_offset', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        ).run(String(dayOffset));
      }
    }
  } catch {
    // Empty body is fine
  }

  const summary = await runAutomationChecks(db, dayOffset);
  return NextResponse.json(summary);
}

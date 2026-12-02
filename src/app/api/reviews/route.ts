import { NextResponse } from "next/server";
import { getDb, type ReviewRow } from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    guestId?: number | null;
    guestName?: string;
    tableId?: string | null;
    rating?: number;
    comment?: string;
    postedToGoogle?: boolean;
  };

  const rating = Number(body.rating);
  if (!rating || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "Rating between 1 and 5 is required." }, { status: 400 });
  }

  const nowIso = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO reviews (guest_id, guest_name, table_id, rating, comment, posted_to_google, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      body.guestId ?? null,
      (body.guestName || "Guest").trim(),
      body.tableId ?? null,
      rating,
      (body.comment || "").trim(),
      body.postedToGoogle ? 1 : 0,
      nowIso
    );

  if (body.guestId && body.postedToGoogle) {
    db.prepare("UPDATE guests SET loyalty_points = loyalty_points + 10 WHERE id = ?").run(body.guestId);
  }

  const review = db
    .prepare("SELECT * FROM reviews WHERE id = ?")
    .get(Number(result.lastInsertRowid)) as ReviewRow;

  return NextResponse.json({ review }, { status: 201 });
}

import { NextResponse } from "next/server";
import { getDb, type GuestRow, type OrderRow } from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    tableId?: string;
    guestId?: number | null;
    items?: Array<{ id: number; name: string; price: number; qty: number }>;
    total?: number;
  };

  const items = body.items ?? [];
  if (items.length === 0) {
    return NextResponse.json({ error: "Order must include at least one item." }, { status: 400 });
  }

  const total =
    typeof body.total === "number"
      ? body.total
      : items.reduce((sum, i) => sum + Number(i.price) * Number(i.qty), 0);

  const nowIso = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO orders (table_id, guest_id, items_json, total, status, created_at)
       VALUES (?, ?, ?, ?, 'preparing', ?)`
    )
    .run(body.tableId || "1", body.guestId ?? null, JSON.stringify(items), total, nowIso);

  let updatedGuest: GuestRow | null = null;
  if (body.guestId) {
    db.prepare("UPDATE guests SET loyalty_points = loyalty_points + 15 WHERE id = ?").run(body.guestId);
    updatedGuest = (db.prepare("SELECT * FROM guests WHERE id = ?").get(body.guestId) as GuestRow) ?? null;
  }

  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(Number(result.lastInsertRowid)) as OrderRow;
  return NextResponse.json({ order, guest: updatedGuest }, { status: 201 });
}

export async function PATCH(request: Request) {
  const db = getDb();
  const body = (await request.json()) as { id?: number; status?: string };
  if (!body.id || !body.status) {
    return NextResponse.json({ error: "Order id and status are required." }, { status: 400 });
  }
  db.prepare("UPDATE orders SET status = ? WHERE id = ?").run(body.status, body.id);
  const order = db.prepare("SELECT * FROM orders WHERE id = ?").get(body.id) as OrderRow;
  return NextResponse.json({ order });
}

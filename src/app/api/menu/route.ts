import { NextResponse } from "next/server";
import { getDb, type MenuItemRow } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const items = db.prepare("SELECT * FROM menu_items ORDER BY id ASC").all() as unknown as MenuItemRow[];
  return NextResponse.json({ menuItems: items });
}

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    name?: string;
    category?: string;
    description?: string;
    price?: number;
    allergens?: string[];
    dietaryTags?: string[];
    ingredients?: string;
    isTopPick?: boolean;
  };

  if (!body.name?.trim() || !body.category?.trim() || typeof body.price !== "number") {
    return NextResponse.json({ error: "Name, category, and price are required." }, { status: 400 });
  }

  const result = db
    .prepare(
      `INSERT INTO menu_items (name, category, description, price, allergens, dietary_tags, ingredients, is_top_pick, available)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
    )
    .run(
      body.name.trim(),
      body.category.trim(),
      (body.description || "").trim(),
      body.price,
      JSON.stringify(body.allergens ?? []),
      JSON.stringify(body.dietaryTags ?? []),
      (body.ingredients || "").toLowerCase(),
      body.isTopPick ? 1 : 0
    );

  const created = db
    .prepare("SELECT * FROM menu_items WHERE id = ?")
    .get(Number(result.lastInsertRowid)) as MenuItemRow;

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    id?: number;
    available?: boolean;
    isTopPick?: boolean;
    price?: number;
  };

  if (!body.id) {
    return NextResponse.json({ error: "Menu item id is required." }, { status: 400 });
  }

  if (typeof body.available === "boolean") {
    db.prepare("UPDATE menu_items SET available = ? WHERE id = ?").run(body.available ? 1 : 0, body.id);
  }
  if (typeof body.isTopPick === "boolean") {
    db.prepare("UPDATE menu_items SET is_top_pick = ? WHERE id = ?").run(body.isTopPick ? 1 : 0, body.id);
  }
  if (typeof body.price === "number") {
    db.prepare("UPDATE menu_items SET price = ? WHERE id = ?").run(body.price, body.id);
  }

  const updated = db.prepare("SELECT * FROM menu_items WHERE id = ?").get(body.id) as MenuItemRow;
  return NextResponse.json({ item: updated });
}

export async function DELETE(request: Request) {
  const db = getDb();
  const { searchParams } = new URL(request.url);
  const id = Number(searchParams.get("id"));
  if (!id) {
    return NextResponse.json({ error: "Missing menu item id." }, { status: 400 });
  }
  db.prepare("DELETE FROM menu_items WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}

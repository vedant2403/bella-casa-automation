import { NextResponse } from "next/server";
import { getDb, type TableRow } from "@/lib/db";

export async function GET() {
  const db = getDb();
  const tables = db.prepare("SELECT * FROM tables ORDER BY created_at ASC").all() as unknown as TableRow[];
  return NextResponse.json({ tables });
}

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as { action?: string; id?: string; label?: string };

  if (body.action === "scan" && body.id) {
    const existing = db.prepare("SELECT * FROM tables WHERE id = ?").get(body.id) as TableRow | undefined;
    if (existing) {
      db.prepare("UPDATE tables SET scans = scans + 1 WHERE id = ?").run(body.id);
    } else {
      db.prepare("INSERT INTO tables (id, label, scans, created_at) VALUES (?, ?, 1, ?)").run(
        body.id,
        `Table ${body.id}`,
        new Date().toISOString()
      );
    }
    const updated = db.prepare("SELECT * FROM tables WHERE id = ?").get(body.id) as TableRow;
    return NextResponse.json({ table: updated });
  }

  const label = (body.label || "").trim();
  if (!label) {
    return NextResponse.json({ error: "Table label is required" }, { status: 400 });
  }
  const slug =
    (body.id || label)
      .toLowerCase()
      .replace(/^table\s+/i, "")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || `table-${Date.now()}`;

  const exists = db.prepare("SELECT id FROM tables WHERE id = ?").get(slug);
  if (exists) {
    return NextResponse.json({ error: "A table with that ID already exists" }, { status: 409 });
  }

  const now = new Date().toISOString();
  db.prepare("INSERT INTO tables (id, label, scans, created_at) VALUES (?, ?, 0, ?)").run(slug, label, now);
  const created = db.prepare("SELECT * FROM tables WHERE id = ?").get(slug) as TableRow;
  return NextResponse.json({ table: created }, { status: 201 });
}

export async function DELETE(request: Request) {
  const db = getDb();
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing table id" }, { status: 400 });
  }
  db.prepare("DELETE FROM tables WHERE id = ?").run(id);
  return NextResponse.json({ ok: true });
}

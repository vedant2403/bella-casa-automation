import { NextResponse } from "next/server";
import { answerMenuQuestion } from "@/lib/ai-menu";
import { getDb, getSettingsMap, type MenuItemRow } from "@/lib/db";

export async function POST(request: Request) {
  const db = getDb();
  const body = (await request.json()) as {
    question?: string;
    history?: Array<{ role: "user" | "assistant"; text: string }>;
  };

  const question = (body.question || "").trim();
  if (!question) {
    return NextResponse.json({ error: "Please enter a question about the menu." }, { status: 400 });
  }

  const menuRows = db.prepare("SELECT * FROM menu_items ORDER BY id ASC").all() as unknown as MenuItemRow[];
  const settings = getSettingsMap(db);
  const restaurantName = settings.restaurant_name || "Bella Casa";

  const response = await answerMenuQuestion(question, menuRows, restaurantName, body.history ?? []);
  return NextResponse.json(response);
}

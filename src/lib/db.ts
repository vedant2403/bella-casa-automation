import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export interface MenuItemRow {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  allergens: string;
  dietary_tags: string;
  ingredients: string;
  is_top_pick: number;
  available: number;
}

export interface GuestRow {
  id: number;
  name: string;
  phone: string;
  email: string;
  birthday: string;
  loyalty_points: number;
  visits: number;
  referral_code: string;
  referred_by: string | null;
  table_id: string | null;
  created_at: string;
}

export interface RewardRow {
  id: number;
  guest_id: number;
  code: string;
  title: string;
  subtitle: string;
  kind: string;
  status: string;
  issued_at: string;
  expires_at: string;
  redeemed_at: string | null;
  reminder_7d_sent: number;
}

export interface MessageRow {
  id: number;
  guest_id: number;
  channel: string;
  trigger_type: string;
  body: string;
  card_title: string | null;
  card_subtitle: string | null;
  card_code: string | null;
  card_days_left: number | null;
  delivery_status: string;
  created_at: string;
}

export interface TableRow {
  id: string;
  label: string;
  scans: number;
  created_at: string;
}

export interface OrderRow {
  id: number;
  table_id: string;
  guest_id: number | null;
  items_json: string;
  total: number;
  status: string;
  created_at: string;
}

export interface ReviewRow {
  id: number;
  guest_id: number | null;
  guest_name: string;
  table_id: string | null;
  rating: number;
  comment: string;
  posted_to_google: number;
  created_at: string;
}

declare global {
  var __bellaCasaDb: DatabaseSync | undefined;
}

function getDbPath() {
  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, "bella-casa.db");
}

function addDaysIso(base: Date, days: number): string {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

function formatMonthDayFromNow(daysFromNow: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  const year = 1995;
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tables (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      scans INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      price REAL NOT NULL,
      allergens TEXT NOT NULL DEFAULT '[]',
      dietary_tags TEXT NOT NULL DEFAULT '[]',
      ingredients TEXT NOT NULL DEFAULT '',
      is_top_pick INTEGER NOT NULL DEFAULT 0,
      available INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS guests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      birthday TEXT NOT NULL,
      loyalty_points INTEGER NOT NULL DEFAULT 25,
      visits INTEGER NOT NULL DEFAULT 1,
      referral_code TEXT NOT NULL UNIQUE,
      referred_by TEXT,
      table_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rewards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guest_id INTEGER NOT NULL,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'welcome',
      status TEXT NOT NULL DEFAULT 'active',
      issued_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      redeemed_at TEXT,
      reminder_7d_sent INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (guest_id) REFERENCES guests(id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      table_id TEXT NOT NULL,
      guest_id INTEGER,
      items_json TEXT NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'preparing',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guest_id INTEGER,
      guest_name TEXT NOT NULL,
      table_id TEXT,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      posted_to_google INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guest_id INTEGER NOT NULL,
      channel TEXT NOT NULL DEFAULT 'sms',
      trigger_type TEXT NOT NULL,
      body TEXT NOT NULL,
      card_title TEXT,
      card_subtitle TEXT,
      card_code TEXT,
      card_days_left INTEGER,
      delivery_status TEXT NOT NULL DEFAULT 'delivered_simulated',
      created_at TEXT NOT NULL,
      FOREIGN KEY (guest_id) REFERENCES guests(id)
    );
  `);

  const settingCount = db.prepare("SELECT COUNT(*) as c FROM settings").get() as { c: number };
  if (settingCount.c === 0) {
    const insertSetting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
    const defaults: Array<[string, string]> = [
      ["restaurant_name", "Bella Casa"],
      ["welcome_offer_badge", "A GIFT BEFORE YOU ORDER"],
      ["welcome_offer_title", "Would you like a FREE APPETIZER on your next visit?"],
      ["welcome_offer_reward", "FREE APPETIZER"],
      ["reward_validity_days", "14"],
      ["google_review_url", "https://www.google.com/maps/search/?api=1&query=Bella+Casa+Restaurant"],
      ["loyalty_points_per_redemption", "50"],
      ["referral_offer_text", "Bring a friend and enjoy a special discount together"],
      ["simulated_day_offset", "0"],
    ];
    for (const [k, v] of defaults) {
      insertSetting.run(k, v);
    }
  }

  const tableCount = db.prepare("SELECT COUNT(*) as c FROM tables").get() as { c: number };
  if (tableCount.c === 0) {
    const insertTable = db.prepare("INSERT INTO tables (id, label, scans, created_at) VALUES (?, ?, ?, ?)");
    const now = new Date().toISOString();
    insertTable.run("1", "Table 1", 18, now);
    insertTable.run("2", "Table 2", 12, now);
    insertTable.run("3", "Table 3", 9, now);
    insertTable.run("patio-1", "Patio 1", 6, now);
  }

  const menuCount = db.prepare("SELECT COUNT(*) as c FROM menu_items").get() as { c: number };
  if (menuCount.c === 0) {
    const insertMenu = db.prepare(`
      INSERT INTO menu_items (name, category, description, price, allergens, dietary_tags, ingredients, is_top_pick, available)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const seedMenu: Array<[string, string, string, number, string[], string[], string, number]> = [
      ["Bruschetta Trio", "Starters", "Tomato, basil, whipped ricotta", 9, ["gluten", "dairy"], ["vegetarian"], "tomato,basil,ricotta,bread,garlic", 0],
      ["Calamari Fritti", "Starters", "Lemon aioli, pickled peppers", 13, ["shellfish", "gluten", "egg"], [], "calamari,squid,lemon,aioli,peppers", 0],
      ["Burrata & Tomato", "Starters", "Heirloom tomato, basil oil", 12, ["dairy"], ["vegetarian", "gluten-free"], "burrata,tomato,basil,olive oil", 0],
      ["Crispy Chicken Wings", "Starters", "Honey chili glaze, fresh herbs", 12, ["gluten", "soy"], ["spicy"], "chicken,wings,honey,chili,herbs", 0],
      ["Margherita Pizza", "Mains", "San Marzano, fior di latte", 16, ["gluten", "dairy"], ["vegetarian"], "pizza,tomato,mozzarella,basil,dough", 0],
      ["Lasagna Bolognese", "Mains", "Slow-cooked beef ragu", 19, ["gluten", "dairy"], [], "pasta,beef,ragu,bechamel,cheese", 0],
      ["Grilled Lemon Chicken", "Mains", "Herb-marinated, roasted veg", 18, [], ["gluten-free", "dairy-free", "nut-free"], "chicken,lemon,herbs,vegetables", 1],
      ["Chicken Parmigiana", "Mains", "Breaded, mozzarella, marinara", 20, ["gluten", "dairy", "egg"], [], "chicken,mozzarella,marinara,breadcrumbs", 0],
      ["Chicken Alfredo", "Mains", "Fettuccine, parmesan cream", 19, ["gluten", "dairy"], [], "chicken,fettuccine,pasta,parmesan,cream", 0],
      ["Mushroom Risotto", "Mains", "Arborio, parmesan, thyme", 18, ["dairy"], ["vegetarian", "gluten-free"], "rice,mushroom,parmesan,thyme", 0],
      ["Tiramisu", "Desserts", "Espresso-soaked ladyfingers", 9, ["gluten", "dairy", "egg"], ["vegetarian"], "espresso,mascarpone,ladyfingers,cocoa", 0],
      ["Panna Cotta", "Desserts", "Vanilla bean, berry compote", 8, ["dairy"], ["vegetarian", "gluten-free"], "cream,vanilla,berries", 0],
      ["Gelato Trio", "Desserts", "Chef selection of three", 7, ["dairy"], ["vegetarian", "gluten-free"], "milk,cream,sugar,gelato", 0],
      ["Fresh Lemonade", "Drinks", "Mint, a little sparkle", 4, [], ["vegan", "gluten-free", "dairy-free"], "lemon,mint,sparkling water", 0],
      ["Espresso", "Drinks", "Double shot", 3, [], ["vegan", "gluten-free", "dairy-free"], "coffee,espresso", 0],
      ["Sparkling Water", "Drinks", "750 ml", 4, [], ["vegan", "gluten-free", "dairy-free"], "water", 0],
    ];

    for (const item of seedMenu) {
      insertMenu.run(
        item[0],
        item[1],
        item[2],
        item[3],
        JSON.stringify(item[4]),
        JSON.stringify(item[5]),
        item[6],
        item[7]
      );
    }
  }

  const guestCount = db.prepare("SELECT COUNT(*) as c FROM guests").get() as { c: number };
  if (guestCount.c === 0) {
    const now = new Date();
    const eightDaysAgo = addDaysIso(now, -8);
    const twoDaysAgo = addDaysIso(now, -2);

    const insertGuest = db.prepare(`
      INSERT INTO guests (name, phone, email, birthday, loyalty_points, visits, referral_code, referred_by, table_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const g1 = insertGuest.run(
      "Elena Vance",
      "(555) 234-8810",
      "elena.vance@example.com",
      formatMonthDayFromNow(5),
      120,
      2,
      "REF-EV24",
      null,
      "1",
      eightDaysAgo
    );

    const g2 = insertGuest.run(
      "Marcus Chen",
      "(555) 891-4420",
      "marcus.chen@example.com",
      "1992-08-22",
      75,
      1,
      "REF-MC91",
      "REF-EV24",
      "2",
      twoDaysAgo
    );

    const insertReward = db.prepare(`
      INSERT INTO rewards (guest_id, code, title, subtitle, kind, status, issued_at, expires_at, redeemed_at, reminder_7d_sent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertReward.run(
      Number(g1.lastInsertRowid),
      "EV-4M9P",
      "FREE APPETIZER",
      "for Elena · next visit",
      "welcome",
      "active",
      eightDaysAgo,
      addDaysIso(new Date(eightDaysAgo), 14),
      null,
      0
    );

    insertReward.run(
      Number(g2.lastInsertRowid),
      "MC-8R2X",
      "FREE APPETIZER",
      "for Marcus · next visit",
      "welcome",
      "active",
      twoDaysAgo,
      addDaysIso(new Date(twoDaysAgo), 14),
      null,
      0
    );

    const insertMsg = db.prepare(`
      INSERT INTO messages (guest_id, channel, trigger_type, body, card_title, card_subtitle, card_code, card_days_left, delivery_status, created_at)
      VALUES (?, 'sms', ?, ?, ?, ?, ?, ?, 'delivered_simulated', ?)
    `);

    insertMsg.run(
      Number(g1.lastInsertRowid),
      "welcome",
      "Welcome to Bella Casa, Elena! Show your unique code on your next visit for a FREE APPETIZER.",
      "FREE APPETIZER",
      "Elena · EV-4M9P",
      "EV-4M9P",
      14,
      eightDaysAgo
    );

    insertMsg.run(
      Number(g2.lastInsertRowid),
      "welcome",
      "Welcome to Bella Casa, Marcus! Show your unique code on your next visit for a FREE APPETIZER.",
      "FREE APPETIZER",
      "Marcus · MC-8R2X",
      "MC-8R2X",
      14,
      twoDaysAgo
    );

    db.prepare(`
      INSERT INTO reviews (guest_id, guest_name, table_id, rating, comment, posted_to_google, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      Number(g1.lastInsertRowid),
      "Elena Vance",
      "1",
      5,
      "Loved the Grilled Lemon Chicken and the AI menu made checking allergens effortless!",
      1,
      eightDaysAgo
    );
  }
}

export function getDb(): DatabaseSync {
  if (!globalThis.__bellaCasaDb) {
    const db = new DatabaseSync(getDbPath());
    initSchema(db);
    globalThis.__bellaCasaDb = db;
  }
  return globalThis.__bellaCasaDb;
}

export function getSettingsMap(db: DatabaseSync): Record<string, string> {
  const rows = db.prepare("SELECT key, value FROM settings").all() as Array<{ key: string; value: string }>;
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  return map;
}

export function generateRewardCode(fullName: string): string {
  const parts = fullName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const firstInitial = parts[0]?.[0] ?? "B";
  const secondInitial = parts[1]?.[0] ?? parts[0]?.[1] ?? "C";
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${firstInitial}${secondInitial}-${suffix}`;
}

export function generateReferralCode(fullName: string): string {
  const clean = fullName.trim().toUpperCase().replace(/[^A-Z]/g, "");
  const prefix = (clean.slice(0, 2) || "BC").padEnd(2, "C");
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `REF-${prefix}${suffix}`;
}

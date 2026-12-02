import type { MenuItemRow } from "./db";

export interface ParsedMenuItem {
  id: number;
  name: string;
  category: string;
  description: string;
  price: number;
  allergens: string[];
  dietaryTags: string[];
  ingredients: string;
  isTopPick: boolean;
  available: boolean;
}

export interface AiMenuResponse {
  answer: string;
  steps: string[];
  items: ParsedMenuItem[];
  recommendedItem: ParsedMenuItem | null;
  engine: "local" | "gemini" | "openai";
}

export function parseMenuItems(rows: MenuItemRow[]): ParsedMenuItem[] {
  return rows
    .filter((r) => r.available === 1)
    .map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      description: r.description,
      price: r.price,
      allergens: safeParseArray(r.allergens),
      dietaryTags: safeParseArray(r.dietary_tags),
      ingredients: r.ingredients.toLowerCase(),
      isTopPick: r.is_top_pick === 1,
      available: r.available === 1,
    }));
}

function safeParseArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function answerMenuQuestion(
  question: string,
  rows: MenuItemRow[],
  restaurantName: string,
  history: Array<{ role: "user" | "assistant"; text: string }> = []
): Promise<AiMenuResponse> {
  const menu = parseMenuItems(rows);

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const llmResult = await callGeminiMenu(question, menu, restaurantName, history, geminiKey);
      if (llmResult) return llmResult;
    } catch {
      // Fall back cleanly to local engine
    }
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey) {
    try {
      const llmResult = await callOpenAiMenu(question, menu, restaurantName, history, openaiKey);
      if (llmResult) return llmResult;
    } catch {
      // Fall back cleanly to local engine
    }
  }

  return runLocalMenuEngine(question, menu, history);
}

function runLocalMenuEngine(
  question: string,
  menu: ParsedMenuItem[],
  history: Array<{ role: "user" | "assistant"; text: string }>
): AiMenuResponse {
  const q = question.toLowerCase().trim();
  const recentContext = history
    .slice(-4)
    .map((h) => h.text.toLowerCase())
    .join(" ");

  const asksGlutenFree = /\b(gluten[- ]?free|celiac|no gluten|gluten)\b/.test(q);
  const asksDairyFree = /\b(dairy[- ]?free|lactose|no dairy|dairy)\b/.test(q);
  const asksVegetarian = /\b(vegetarian|veggie|meatless)\b/.test(q);
  const asksVegan = /\b(vegan|plant[- ]?based)\b/.test(q);
  const asksNutFree = /\b(nut[- ]?free|peanut|tree nut|nuts)\b/.test(q);
  const asksShellfishFree = /\b(shellfish|seafood allergy)\b/.test(q);
  const asksSpicy = /\b(spicy|hot|chili)\b/.test(q);

  const priceMatch = q.match(/(?:under|below|less than|cheaper than|<=?)\s*\$?(\d+)/);
  const maxPrice = priceMatch ? Number(priceMatch[1]) : null;

  const keywords = [
    "chicken",
    "pizza",
    "pasta",
    "beef",
    "lasagna",
    "calamari",
    "burrata",
    "mushroom",
    "risotto",
    "lemon",
    "tiramisu",
    "gelato",
    "espresso",
    "lemonade",
    "starter",
    "starters",
    "appetizer",
    "main",
    "mains",
    "entree",
    "dessert",
    "desserts",
    "drink",
    "drinks",
    "beverage",
  ];

  let matchedTopics = keywords.filter((kw) => q.includes(kw));
  if (
    matchedTopics.length === 0 &&
    (asksGlutenFree || asksDairyFree || asksVegetarian || asksVegan || asksNutFree) &&
    recentContext.includes("chicken")
  ) {
    matchedTopics = ["chicken"];
  }

  let candidates = [...menu];
  if (matchedTopics.length > 0) {
    const topicFiltered = candidates.filter((item) => {
      const hay = `${item.name} ${item.category} ${item.description} ${item.ingredients}`.toLowerCase();
      return matchedTopics.some((t) => {
        if (t === "appetizer") return item.category.toLowerCase() === "starters";
        if (t === "entree") return item.category.toLowerCase() === "mains";
        if (t === "beverage") return item.category.toLowerCase() === "drinks";
        return hay.includes(t);
      });
    });
    if (topicFiltered.length > 0) {
      candidates = topicFiltered;
    }
  }

  // Handle combined allergen + ingredient check (e.g., "Is the chicken gluten-free?")
  if (asksGlutenFree) {
    const safe = candidates.filter(
      (i) => !i.allergens.includes("gluten") || i.dietaryTags.includes("gluten-free")
    );
    const unsafe = candidates.filter(
      (i) => i.allergens.includes("gluten") && !i.dietaryTags.includes("gluten-free")
    );
    const topPick = safe.find((i) => i.isTopPick) ?? safe[0] ?? null;

    if (safe.length > 0 && unsafe.length > 0 && matchedTopics.length > 0) {
      const unsafeNames = unsafe.map((u) => u.name.replace("Chicken ", "")).join(" and ");
      return {
        answer: `Some of it is. ${unsafeNames} contain gluten, but our ${topPick!.name} is naturally gluten-free. I'd go with this one:`,
        steps: ["Checking menu information", "Reading allergen details"],
        items: [],
        recommendedItem: topPick,
        engine: "local",
      };
    }

    if (safe.length > 0) {
      return {
        answer: `Yes! We have ${safe.length} gluten-free option${safe.length > 1 ? "s" : ""}:`,
        steps: ["Checking menu information", "Reading allergen details"],
        items: safe,
        recommendedItem: topPick,
        engine: "local",
      };
    }

    return {
      answer: "None of those specific items are gluten-free, though we can customize select dishes—please check with your server.",
      steps: ["Checking menu information", "Reading allergen details"],
      items: [],
      recommendedItem: null,
      engine: "local",
    };
  }

  if (asksDairyFree) {
    candidates = candidates.filter(
      (i) => !i.allergens.includes("dairy") || i.dietaryTags.includes("dairy-free")
    );
  }
  if (asksVegetarian) {
    candidates = candidates.filter(
      (i) => i.dietaryTags.includes("vegetarian") || i.dietaryTags.includes("vegan")
    );
  }
  if (asksVegan) {
    candidates = candidates.filter((i) => i.dietaryTags.includes("vegan"));
  }
  if (asksNutFree) {
    candidates = candidates.filter((i) => !i.allergens.includes("nuts"));
  }
  if (asksShellfishFree) {
    candidates = candidates.filter((i) => !i.allergens.includes("shellfish"));
  }
  if (asksSpicy) {
    candidates = candidates.filter(
      (i) => i.dietaryTags.includes("spicy") || i.description.toLowerCase().includes("chili")
    );
  }
  if (maxPrice !== null) {
    candidates = candidates.filter((i) => i.price <= maxPrice);
  }

  if (/\b(recommend|best|popular|favorite|top|suggest)\b/.test(q)) {
    const picks = candidates.filter((i) => i.isTopPick);
    const rec = picks[0] ?? candidates[0] ?? null;
    return {
      answer: rec
        ? `Our top guest favorite right now is ${rec.name} (${rec.description}). I'd go with this one:`
        : "Everything on the menu is fresh today—let me know what flavors or dietary needs you prefer!",
      steps: ["Checking guest favorites", "Reviewing kitchen availability"],
      items: [],
      recommendedItem: rec,
      engine: "local",
    };
  }

  if (candidates.length === 0) {
    return {
      answer:
        "I couldn't find an exact match for that filter on today's menu. Try asking for chicken, pasta, gluten-free, vegetarian, or items under $15!",
      steps: ["Checking menu information"],
      items: [],
      recommendedItem: null,
      engine: "local",
    };
  }

  if (matchedTopics.includes("chicken")) {
    return {
      answer: `Yes! We have ${candidates.length} chicken dish${candidates.length > 1 ? "es" : ""}:`,
      steps: ["Checking menu information"],
      items: candidates,
      recommendedItem: null,
      engine: "local",
    };
  }

  return {
    answer: `Here ${candidates.length === 1 ? "is 1 matching option" : `are ${candidates.length} options`} from our menu:`,
    steps: ["Checking menu information", "Reading allergen details"],
    items: candidates.slice(0, 6),
    recommendedItem: null,
    engine: "local",
  };
}

async function callGeminiMenu(
  question: string,
  menu: ParsedMenuItem[],
  restaurantName: string,
  history: Array<{ role: "user" | "assistant"; text: string }>,
  apiKey: string
): Promise<AiMenuResponse | null> {
  const menuContext = menu.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    description: m.description,
    price: m.price,
    allergens: m.allergens,
    dietaryTags: m.dietaryTags,
    isTopPick: m.isTopPick,
  }));

  const prompt = `You are ${restaurantName} AI, a concise, helpful restaurant menu assistant.
Only cite items from this menu JSON:
${JSON.stringify(menuContext)}

Conversation history:
${history.map((h) => `${h.role}: ${h.text}`).join("\n")}

User question: ${question}

Respond strictly in valid JSON with shape:
{
  "answer": "short friendly answer (1-2 sentences)",
  "itemIds": [number],
  "recommendedItemId": number | null
}`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );

  if (!res.ok) return null;
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const raw = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!raw) return null;
  const parsed = JSON.parse(raw) as {
    answer?: string;
    itemIds?: number[];
    recommendedItemId?: number | null;
  };
  const byId = new Map(menu.map((m) => [m.id, m]));
  const items = (parsed.itemIds ?? []).map((id) => byId.get(id)).filter((x): x is ParsedMenuItem => Boolean(x));
  const recommendedItem = parsed.recommendedItemId ? byId.get(parsed.recommendedItemId) ?? null : null;

  return {
    answer: parsed.answer || "Here is what I found on our menu:",
    steps: ["Checking menu information", "Reading allergen details"],
    items,
    recommendedItem,
    engine: "gemini",
  };
}

async function callOpenAiMenu(
  question: string,
  menu: ParsedMenuItem[],
  restaurantName: string,
  history: Array<{ role: "user" | "assistant"; text: string }>,
  apiKey: string
): Promise<AiMenuResponse | null> {
  const menuContext = menu.map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category,
    description: m.description,
    price: m.price,
    allergens: m.allergens,
    dietaryTags: m.dietaryTags,
  }));

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are ${restaurantName} AI. Ground every reply strictly in this menu JSON: ${JSON.stringify(menuContext)}. Return JSON: {"answer": string, "itemIds": number[], "recommendedItemId": number|null}.`,
        },
        ...history.map((h) => ({
          role: h.role,
          content: h.text,
        })),
        { role: "user", content: question },
      ],
    }),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content;
  if (!raw) return null;
  const parsed = JSON.parse(raw) as {
    answer?: string;
    itemIds?: number[];
    recommendedItemId?: number | null;
  };
  const byId = new Map(menu.map((m) => [m.id, m]));
  const items = (parsed.itemIds ?? []).map((id) => byId.get(id)).filter((x): x is ParsedMenuItem => Boolean(x));
  const recommendedItem = parsed.recommendedItemId ? byId.get(parsed.recommendedItemId) ?? null : null;

  return {
    answer: parsed.answer || "Here is what I found on our menu:",
    steps: ["Checking menu information", "Reading allergen details"],
    items,
    recommendedItem,
    engine: "openai",
  };
}

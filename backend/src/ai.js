import { db } from "./db.js";

export function buildMetrics() {
  const today = "2026-06-18";
  const summary = db.prepare(`
    SELECT
      COALESCE(SUM(total), 0) as todaySales,
      COUNT(*) as totalOrders,
      SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END) as pendingOrders
    FROM orders
    WHERE date(created_at) = date(?)
  `).get(today);

  const best = db.prepare(`
    SELECT mi.name, SUM(oi.quantity) as quantity, SUM(oi.quantity * oi.price) as revenue
    FROM order_items oi
    JOIN menu_items mi ON mi.id = oi.menu_item_id
    JOIN orders o ON o.id = oi.order_id
    WHERE date(o.created_at) = date(?)
    GROUP BY mi.id
    ORDER BY quantity DESC
    LIMIT 1
  `).get(today);

  const slow = db.prepare(`
    SELECT mi.name, COALESCE(SUM(oi.quantity), 0) as quantity
    FROM menu_items mi
    LEFT JOIN order_items oi ON oi.menu_item_id = mi.id
    LEFT JOIN orders o ON o.id = oi.order_id AND date(o.created_at) = date(?)
    GROUP BY mi.id
    ORDER BY quantity ASC
    LIMIT 1
  `).get(today);

  const lowStock = db.prepare(`
    SELECT name, current_quantity, unit, low_stock_threshold
    FROM ingredients
    WHERE current_quantity <= low_stock_threshold
    ORDER BY (current_quantity / NULLIF(low_stock_threshold, 0)) ASC
  `).all();

  const hourly = db.prepare(`
    SELECT strftime('%H:00', created_at) as hour, COUNT(*) as orders
    FROM orders
    WHERE date(created_at) = date(?)
    GROUP BY hour
    ORDER BY orders DESC
    LIMIT 1
  `).get(today);

  const stockUsage = db.prepare(`
    SELECT i.name, i.unit, SUM(st.quantity) as used
    FROM stock_transactions st
    JOIN ingredients i ON i.id = st.ingredient_id
    WHERE st.type = 'OUT'
    GROUP BY i.id
    ORDER BY used DESC
    LIMIT 5
  `).all();

  return {
    date: today,
    summary,
    bestSellingItem: best || null,
    slowMovingItem: slow || null,
    lowStock,
    peakOrderPattern: hourly || null,
    stockUsage
  };
}

export function fallbackInsight(metrics) {
  const low = metrics.lowStock.map((item) => `${item.name} (${item.current_quantity}${item.unit})`).join(", ") || "no critical ingredients";
  const best = metrics.bestSellingItem?.name || "no clear winner yet";
  const slow = metrics.slowMovingItem?.name || "new menu items";
  const peak = metrics.peakOrderPattern?.hour || "lunch";
  return {
    source: "Local rule-based insight",
    generatedAt: new Date().toISOString(),
    bullets: [
      `${best} is today's best seller; keep it visible in the customer portal and prep enough portions for the next rush.`,
      `Low stock risk: ${low}. Restock these before dinner or mark dependent items unavailable.`,
      `${slow} is moving slowly today; bundle it with a drink or offer it as a limited coupon promotion.`,
      `Peak activity is around ${peak}; schedule one extra kitchen runner and batch prep rice/noodle bases before then.`,
      "Tomorrow prep suggestion: prioritize chicken, rice, coconut milk, and the top dessert based on today's item mix."
    ]
  };
}

export async function generateAiInsight() {
  const metrics = buildMetrics();
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return { metrics, insight: fallbackInsight(metrics) };

  try {
    const response = await fetch(process.env.AI_API_URL || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: "You are a restaurant operations analyst. Return concise practical F&B management insights as JSON with a bullets array."
          },
          {
            role: "user",
            content: `Analyze this restaurant data and provide best seller, low stock risk, promotion, slow mover, peak pattern, and prep suggestion: ${JSON.stringify(metrics)}`
          }
        ],
        response_format: { type: "json_object" }
      })
    });
    if (!response.ok) throw new Error(`AI request failed: ${response.status}`);
    const payload = await response.json();
    const parsed = JSON.parse(payload.choices?.[0]?.message?.content || "{}");
    return {
      metrics,
      insight: {
        source: "AI Restaurant Co-Pilot",
        generatedAt: new Date().toISOString(),
        bullets: Array.isArray(parsed.bullets) ? parsed.bullets : fallbackInsight(metrics).bullets
      }
    };
  } catch (error) {
    return {
      metrics,
      insight: {
        ...fallbackInsight(metrics),
        source: "Local fallback after AI error",
        error: error.message
      }
    };
  }
}

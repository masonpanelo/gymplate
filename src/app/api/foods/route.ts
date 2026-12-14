import { normalizeOff, normalizeUsda, type OffProduct, type UsdaFood } from "@/lib/foodSearch";
import type { FoodItem } from "@/lib/types";

/**
 * GET /api/foods?q=chicken
 * Server-side proxy so the USDA API key never reaches the browser.
 * Queries USDA FoodData Central and Open Food Facts in parallel; either one failing still returns the other's results.
 * Successful searches are cached in memory for an hour, so repeat searches don't use up the API rate limits.
 */

type Payload = { results: FoodItem[]; errors: string[]; usdaKey: "custom" | "demo" };
const cache = new Map<string, { at: number; data: Payload }>();
const TTL = 60 * 60 * 1000;
const OFF_HEADERS = { "User-Agent": "GymPlate/1.0 (MIS325 class project)" };
const OFF_FIELDS = "code,product_name,brands,serving_size,serving_quantity,nutriments";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  const customKey = (process.env.USDA_API_KEY ?? "").trim();
  const key = customKey || "DEMO_KEY";
  const usdaKey = customKey ? "custom" : "demo";
  if (q.length < 3) return Response.json({ results: [], errors: [], usdaKey } satisfies Payload);

  const hit = cache.get(q);
  if (hit && Date.now() - hit.at < TTL) return Response.json(hit.data);

  const errors: string[] = [];

  const usda = fetchJson<{ foods?: UsdaFood[] }>(
    `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&pageSize=20&dataType=${encodeURIComponent("Foundation,SR Legacy,Branded")}`,
  )
    .then((d) => (d.foods ?? []).map(normalizeUsda).filter((x): x is FoodItem => !!x))
    .catch((e: Error) => {
      const limited = e.message.includes("429");
      errors.push(
        limited && usdaKey === "demo"
          ? "USDA: the shared demo key hit its hourly limit (add USDA_API_KEY in Vercel and redeploy)"
          : limited
            ? "USDA: too many searches this hour, try again shortly"
            : `USDA: ${e.message}`,
      );
      return [] as FoodItem[];
    });

  // Open Food Facts: newer search service first, then the classic endpoint if it's down.
  const off = fetchJson<{ hits?: OffProduct[] }>(
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=15&fields=${OFF_FIELDS}`,
    OFF_HEADERS,
  )
    .then((d) => {
      if (!Array.isArray(d.hits)) throw new Error("unexpected response");
      return d.hits;
    })
    .catch(() =>
      fetchJson<{ products?: OffProduct[] }>(
        `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=15&fields=${OFF_FIELDS}`,
        OFF_HEADERS,
      ).then((d) => d.products ?? []),
    )
    .then((products) => products.map(normalizeOff).filter((x): x is FoodItem => !!x))
    .catch((e: Error) => {
      errors.push(`Open Food Facts: ${e.message.includes("503") ? "busy right now" : e.message}`);
      return [] as FoodItem[];
    });

  const [a, b] = await Promise.all([usda, off]);
  // Generic USDA foods first (best for whole foods like "chicken breast"), then branded items, de-duplicated by name+brand.
  const seen = new Set<string>();
  const results = [...a.filter((f) => !f.brand), ...a.filter((f) => f.brand), ...b].filter((f) => {
    const k = `${f.name}|${f.brand ?? ""}`.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const data: Payload = { results: results.slice(0, 30), errors, usdaKey };
  if (results.length) {
    if (cache.size > 300) cache.delete(cache.keys().next().value!);
    cache.set(q, { at: Date.now(), data });
  }
  return Response.json(data);
}

async function fetchJson<T>(url: string, headers: Record<string, string> = {}): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (e) {
    throw new Error(e instanceof Error && e.name === "AbortError" ? "timed out" : (e as Error).message);
  } finally {
    clearTimeout(t);
  }
}

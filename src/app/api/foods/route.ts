import { normalizeOff, normalizeUsda, type OffProduct, type UsdaFood } from "@/lib/foodSearch";
import type { FoodItem } from "@/lib/types";

/**
 * GET /api/foods?q=chicken
 * Server-side proxy so the USDA API key never reaches the browser.
 * Queries USDA FoodData Central and Open Food Facts in parallel; either one failing still returns the other's results.
 */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return Response.json({ results: [], errors: [] });

  const key = process.env.USDA_API_KEY || "DEMO_KEY";
  const errors: string[] = [];

  const usda = fetchJson<{ foods?: UsdaFood[] }>(
    `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key)}&query=${encodeURIComponent(q)}&pageSize=20&dataType=${encodeURIComponent("Foundation,SR Legacy,Branded")}`,
  )
    .then((d) => (d.foods ?? []).map(normalizeUsda).filter((x): x is FoodItem => !!x))
    .catch((e: Error) => {
      errors.push(`USDA: ${e.message}`);
      return [] as FoodItem[];
    });

  const off = fetchJson<{ products?: OffProduct[] }>(
    `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=15&fields=code,product_name,brands,serving_size,serving_quantity,nutriments`,
    { "User-Agent": "GymPlate/1.0 (MIS325 class project)" },
  )
    .then((d) => (d.products ?? []).map(normalizeOff).filter((x): x is FoodItem => !!x))
    .catch((e: Error) => {
      errors.push(`Open Food Facts: ${e.message}`);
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
  return Response.json({ results: results.slice(0, 30), errors });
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

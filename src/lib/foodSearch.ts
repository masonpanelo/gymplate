import type { FoodItem } from "./types";

/* Normalizers for the two external food databases. Kept separate from the route so they can be unit-tested. */

const r1 = (n: number) => Math.round(n * 10) / 10;

interface UsdaNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  unitName?: string;
  value?: number;
}
export interface UsdaFood {
  fdcId: number;
  description: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: UsdaNutrient[];
}

function usdaValue(ns: UsdaNutrient[], ids: number[]): number | null {
  for (const id of ids) {
    const n = ns.find((x) => x.nutrientId === id || x.nutrientNumber === String(id));
    if (n && typeof n.value === "number") return n.value;
  }
  return null;
}

/** USDA search values are per 100 g. Branded foods with a gram/ml serving size are converted to one serving. */
export function normalizeUsda(f: UsdaFood): FoodItem | null {
  const ns = f.foodNutrients ?? [];
  let kcal = usdaValue(ns, [1008, 2047, 2048]);
  if (kcal === null) {
    const kj = usdaValue(ns, [1062]);
    kcal = kj === null ? null : kj / 4.184;
  }
  if (kcal === null) return null;
  const protein = usdaValue(ns, [1003]) ?? 0;
  const carbs = usdaValue(ns, [1005, 1050]) ?? 0;
  const fat = usdaValue(ns, [1004, 1085]) ?? 0;
  const unit = (f.servingSizeUnit ?? "").toLowerCase();
  const perServing = f.dataType === "Branded" && f.servingSize && (unit === "g" || unit === "ml" || unit === "grm" || unit === "mlt");
  const factor = perServing ? f.servingSize! / 100 : 1;
  const unitLabel = unit.startsWith("m") ? "ml" : "g";
  const label = perServing
    ? f.householdServingFullText
      ? `${f.householdServingFullText} (${r1(f.servingSize!)} ${unitLabel})`
      : `${r1(f.servingSize!)} ${unitLabel}`
    : "100 g";
  return {
    source: "usda",
    source_id: String(f.fdcId),
    name: titleCase(f.description),
    brand: f.brandName || f.brandOwner || null,
    serving_label: label,
    calories: Math.round(kcal * factor),
    protein: r1(protein * factor),
    carbs: r1(carbs * factor),
    fat: r1(fat * factor),
  };
}

export interface OffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_size?: string;
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
}

/** Open Food Facts: use per-serving values when the label has them, otherwise per 100 g. */
export function normalizeOff(p: OffProduct): FoodItem | null {
  const n = p.nutriments ?? {};
  const num = (k: string) => (n[k] === undefined || n[k] === "" ? null : Number(n[k]));
  const name = (p.product_name ?? "").trim();
  if (!name) return null;
  const servingKcal = num("energy-kcal_serving");
  if (servingKcal !== null && p.serving_size) {
    return {
      source: "off",
      source_id: p.code ?? null,
      name,
      brand: p.brands?.split(",")[0]?.trim() || null,
      serving_label: p.serving_size,
      calories: Math.round(servingKcal),
      protein: r1(num("proteins_serving") ?? 0),
      carbs: r1(num("carbohydrates_serving") ?? 0),
      fat: r1(num("fat_serving") ?? 0),
    };
  }
  const kcal = num("energy-kcal_100g");
  if (kcal === null) return null;
  return {
    source: "off",
    source_id: p.code ?? null,
    name,
    brand: p.brands?.split(",")[0]?.trim() || null,
    serving_label: "100 g",
    calories: Math.round(kcal),
    protein: r1(num("proteins_100g") ?? 0),
    carbs: r1(num("carbohydrates_100g") ?? 0),
    fat: r1(num("fat_100g") ?? 0),
  };
}

function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

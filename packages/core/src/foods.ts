import catalogue from "../../../data/foods/foods.json";
export const foods = catalogue;
export function searchFoods(query: string, limit = 30) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return foods
    .filter((f) => terms.every((term) => f.name.toLowerCase().includes(term)))
    .slice(0, limit);
}
export function foodNutrition(food: (typeof foods)[number], grams: number) {
  if (!Number.isFinite(grams) || grams <= 0)
    throw Error("Enter a positive food weight.");
  const scale = grams / 100;
  return {
    kcal: Math.round(food.kcal * scale * 10) / 10,
    protein: Math.round(food.protein * scale * 10) / 10,
    carbs: Math.round(food.carbs * scale * 10) / 10,
    fat: Math.round(food.fat * scale * 10) / 10,
  };
}

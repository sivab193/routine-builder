import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const snapshots = [
  {
    file: "data/raw/foundation/FoodData_Central_foundation_food_json_2026-10-29.json",
    dataset: "Foundation Foods",
    url: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip",
  },
  {
    file: "data/raw/legacy/FoodData_Central_sr_legacy_food_json_2018-04.json",
    dataset: "SR Legacy",
    url: "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_json_2018-04.zip",
  },
];
const foods = [],
  sources = [];
for (const snapshot of snapshots) {
  const raw = await readFile(snapshot.file),
    document = JSON.parse(raw),
    rows = Object.values(document).find(Array.isArray);
  sources.push({
    dataset: snapshot.dataset,
    url: snapshot.url,
    sourceSha256: createHash("sha256").update(raw).digest("hex"),
    sourceRecords: rows.length,
  });
  for (const food of rows) {
    const nutrient = (id) =>
      food.foodNutrients.find((n) => n.nutrient?.id === id)?.amount;
    const kcal = nutrient(2048) ?? nutrient(1008) ?? nutrient(2047),
      protein = nutrient(1003),
      carbs = nutrient(1005),
      fat = nutrient(1004);
    if (
      ![kcal, protein, carbs, fat].every(
        (n) => typeof n === "number" && Number.isFinite(n) && n >= 0,
      )
    )
      continue;
    foods.push({
      id: "fdc-" + food.fdcId,
      fdcId: food.fdcId,
      name: food.description,
      kcal,
      protein,
      carbs,
      fat,
      perGrams: 100,
      portions: (food.foodPortions ?? [])
        .filter((p) => p.gramWeight > 0)
        .map((p) => ({
          label:
            p.portionDescription ||
            [
              p.amount,
              p.measureUnit?.name !== "undetermined" ? p.measureUnit?.name : "",
              p.modifier,
            ]
              .filter(Boolean)
              .join(" "),
          grams: p.gramWeight,
        })),
      source: "USDA FoodData Central",
      dataset: snapshot.dataset,
      licence: "CC0-1.0",
    });
  }
}
foods.sort((a, b) => a.name.localeCompare(b.name));
await mkdir("data/foods", { recursive: true });
const data = JSON.stringify(foods) + "\n";
await writeFile("data/foods/foods.json", data);
await writeFile(
  "data/foods/manifest.json",
  JSON.stringify(
    {
      fetchedAt: new Date().toISOString(),
      source: "https://fdc.nal.usda.gov/",
      licence: "CC0-1.0",
      records: foods.length,
      sha256: createHash("sha256").update(data).digest("hex"),
      sources,
      note: "Nutrients per 100 g. Records missing energy or a macronutrient are excluded. Original USDA portion gram weights retained.",
    },
    null,
    2,
  ) + "\n",
);
console.log(`Imported ${foods.length} licensed food records.`);

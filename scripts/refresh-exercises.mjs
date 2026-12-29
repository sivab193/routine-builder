import { writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
const url =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json";
const response = await fetch(url);
if (!response.ok) throw new Error(`Source returned ${response.status}`);
const raw = await response.json();
const clean = raw.map((e) => ({
  id: e.id,
  name: e.name,
  muscle: e.primaryMuscles.join(", "),
  equipment: e.equipment,
  instructions: e.instructions,
  category: e.category,
  source: "free-exercise-db",
  licence: "Unlicense",
}));
if (clean.length < 150 || clean.some((e) => !e.id || !e.name))
  throw new Error("Dataset validation failed");
const data = JSON.stringify(clean, null, 2) + "\n";
await mkdir("data/exercises", { recursive: true });
await writeFile("data/exercises/exercises.json", data);
await writeFile(
  "data/exercises/manifest.json",
  JSON.stringify(
    {
      source: url,
      licence: "Unlicense",
      fetchedAt: new Date().toISOString(),
      sha256: createHash("sha256").update(data).digest("hex"),
      records: clean.length,
      note: "Metadata only. All images excluded.",
    },
    null,
    2,
  ) + "\n",
);
console.log(`Imported ${clean.length} exercises without images.`);

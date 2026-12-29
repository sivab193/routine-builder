# Data provenance

## Bundled now

897 exercise text records from [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db). The upstream README distinguishes public-domain JSON under the Unlicense from images with unresolved provenance. **No images or image URLs are imported.**

`data/exercises/exercises.json` contains metadata only. Every row has `source` and `licence`. The adjacent `manifest.json` records fetch date, record count and SHA-256 of the vendored file; `LICENSE` retains the source licence. Run `node scripts/refresh-exercises.mjs` to deliberately refresh and regenerate the manifest. Review licence changes before refreshing.

## Food metadata

`data/foods/foods.json` bundles 8,157 complete nutrition records from official USDA FoodData Central Foundation Foods (2026-10-29) and SR Legacy (2018-04) JSON downloads. USDA data is public domain/CC0; see the [API guide](https://fdc.nal.usda.gov/api-guide.html) and [downloads](https://fdc.nal.usda.gov/download-datasets.html). Records retain FDC IDs, source and licence. Values are per 100 g, with original portion weights. Records missing energy or a macronutrient are excluded rather than guessed.

`scripts/import-usda.mjs` reads explicitly downloaded raw JSON in ignored `data/raw/`. The checked-in manifest records source URLs, input/output checksums and counts. Raw archives and personal logs are not committed. User-created foods/recipes remain separate. No INDB, Open Food Facts, wger or third-party recipe corpus is bundled.

Keep CC0/Unlicense sources separate from CC BY-SA/ODbL derived data. Never hotlink exercise GIFs or unlicensed scraped recipe photos. User-created food/exercise/recipe entries are separate records and must not be overwritten on a seed refresh.

## ZeroHour

The import adapter follows the existing `title`, `date`, `timezone`, `category` fields in the owner's `sivab193/zerohour` hook/modal. Import is explicit JSON supplied by the owner, deduped by legacy ID, and private by default. No original database is fetched or modified.

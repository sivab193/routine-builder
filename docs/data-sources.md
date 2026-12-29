# Data provenance

## Bundled now

897 exercise text records from [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db). The upstream README distinguishes public-domain JSON under the Unlicense from images with unresolved provenance. **No images or image URLs are imported.**

`data/exercises/exercises.json` contains metadata only. Every row has `source` and `licence`. The adjacent `manifest.json` records fetch date, record count and SHA-256 of the vendored file; `LICENSE` retains the source licence. Run `node scripts/refresh-exercises.mjs` to deliberately refresh and regenerate the manifest. Review licence changes before refreshing.

## Not bundled yet

Food values are manual input. No USDA, INDB, Open Food Facts, wger or recipe corpus content is shipped or claimed as ingested. Their recommended import plans remain in the original specification. Re-check their actual licences and formats when implementing ingestion; the handoff research is not a substitute for checking an upstream snapshot.

Keep CC0/Unlicense sources separate from CC BY-SA/ODbL derived data. Never hotlink exercise GIFs or unlicensed scraped recipe photos. User-created food/exercise/recipe entries are separate records and must not be overwritten on a seed refresh.

## ZeroHour

The import adapter follows the existing `title`, `date`, `timezone`, `category` fields in the owner's `sivab193/zerohour` hook/modal. Import is explicit JSON supplied by the owner, deduped by legacy ID, and private by default. No original database is fetched or modified.

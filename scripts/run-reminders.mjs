// Run from the deployment's scheduler. This script never contains credentials.
const base = process.env.ROUTINE_APP_URL,
  secret = process.env.REMINDER_CRON_SECRET;
if (!base || !secret)
  throw Error(
    "Set ROUTINE_APP_URL and REMINDER_CRON_SECRET in the scheduler environment.",
  );
async function post(path) {
  const r = await fetch(new URL(path, base), {
    method: "POST",
    headers: { Authorization: "Bearer " + secret },
    signal: AbortSignal.timeout(60000),
  });
  if (!r.ok) throw Error("Scheduler endpoint returned " + r.status);
  return r.json();
}
let cursor = null;
do {
  const r = await post(
    "/api/reminders/prepare" +
      (cursor ? "?after=" + encodeURIComponent(cursor) : ""),
  );
  cursor = r.nextCursor;
  console.log("Prepared", r.owners, "accounts;", r.queued, "new reminders");
} while (cursor);
for (let i = 0; i < 100; i++) {
  const result = await post("/api/reminders/dispatch");
  console.log("Processed", result.processed, "reminders");
  if (result.processed < 30) break;
}

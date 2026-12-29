import { createClient } from "@supabase/supabase-js";
import { assembleWorkspace, planReminders } from "@routine/core";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const secret = process.env.REMINDER_CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`)
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    return Response.json(
      { error: "Configure the server database connection." },
      { status: 503 },
    );
  const db = createClient(url, key, { auth: { persistSession: false } }),
    cursor = new URL(request.url).searchParams.get("after");
  if (cursor && !/^[0-9a-f-]{36}$/i.test(cursor))
    return Response.json({ error: "Invalid cursor" }, { status: 400 });
  try {
    let query = db
      .from("notification_preferences")
      .select("owner_id")
      .order("owner_id")
      .limit(50);
    if (cursor) query = query.gt("owner_id", cursor);
    const owners = await query;
    if (owners.error) throw owners.error;
    const now = new Date(),
      until = new Date(+now + 8 * 86400000);
    let queued = 0,
      cancelled = 0,
      unavailable = 0;
    for (const { owner_id } of owners.data) {
      try {
        const records: Record<string, import("@routine/core").SyncRow> = {};
        for (let offset = 0; ; offset += 500) {
          const r = await db
            .from("sync_records")
            .select("key,value,revision,change_seq")
            .eq("owner_id", owner_id)
            .order("key")
            .range(offset, offset + 499);
          if (r.error) throw r.error;
          for (const row of r.data) records[row.key] = row;
          if (r.data.length < 500) break;
        }
        if (!Object.keys(records).length) {
          unavailable++;
          continue;
        }
        const state = assembleWorkspace(records),
          reminders = planReminders(state, now, until).filter(
            (r) => r.channel !== "local",
          ),
          active = new Set(reminders.map((r) => owner_id + ":" + r.id));
        const pending = await db
          .from("reminder_jobs")
          .select("id,dedupe_key")
          .eq("owner_id", owner_id)
          .eq("status", "pending")
          .neq("payload->>kind", "circle")
          .gte("scheduled_for", now.toISOString())
          .lte("scheduled_for", until.toISOString());
        if (pending.error) throw pending.error;
        for (const row of pending.data.filter(
          (row) => !active.has(row.dedupe_key),
        )) {
          const r = await db
            .from("reminder_jobs")
            .update({
              status: "cancelled",
              error: "Schedule changed or routine block completed.",
            })
            .eq("id", row.id)
            .eq("status", "pending");
          if (r.error) throw r.error;
          cancelled++;
        }
        for (const reminder of reminders) {
          const existing = await db
            .from("reminder_jobs")
            .select("id,status")
            .eq("dedupe_key", owner_id + ":" + reminder.id)
            .maybeSingle();
          if (existing.error) throw existing.error;
          if (existing.data) {
            if (existing.data.status === "pending") {
              const r = await db
                .from("reminder_jobs")
                .update({
                  scheduled_for: reminder.at,
                  channel: reminder.channel,
                  payload: {
                    title: reminder.title,
                    body: reminder.body,
                    kind: reminder.kind,
                    deepLink: reminder.deepLink,
                  },
                })
                .eq("id", existing.data.id)
                .eq("status", "pending");
              if (r.error) throw r.error;
            }
            continue;
          }
          const result = await db.from("reminder_jobs").insert({
            owner_id,
            scheduled_for: reminder.at,
            channel: reminder.channel,
            dedupe_key: owner_id + ":" + reminder.id,
            payload: {
              title: reminder.title,
              body: reminder.body,
              kind: reminder.kind,
              deepLink: reminder.deepLink,
            },
          });
          if (result.error && result.error.code !== "23505") throw result.error;
          queued++;
        }
      } catch {
        unavailable++;
      }
    }
    return Response.json({
      owners: owners.data.length,
      queued,
      cancelled,
      unavailable,
      nextCursor:
        owners.data.length === 50 ? owners.data.at(-1)!.owner_id : null,
    });
  } catch {
    return Response.json(
      { error: "Reminder preparation failed." },
      { status: 500 },
    );
  }
}

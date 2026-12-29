import { createClient } from "@supabase/supabase-js";
import {
  dispatchReminders,
  DeliveryFailure,
  type DeliveryJob,
} from "@routine/api-client";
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
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const result = await dispatchReminders(
      {
        async allowed(id) {
          const result = await db.rpc("can_deliver_job", { target: id });
          if (result.error) throw result.error;
          return result.data === true;
        },
        async claim() {
          const r = await db.rpc("claim_reminders", { batch_size: 30 });
          if (r.error) throw r.error;
          return r.data;
        },
        async preference(owner) {
          const r = await db
            .from("notification_preferences")
            .select("*")
            .eq("owner_id", owner)
            .maybeSingle();
          if (r.error) throw r.error;
          return r.data;
        },
        async update(id, patch) {
          const r = await db.from("reminder_jobs").update(patch).eq("id", id);
          if (r.error) throw r.error;
        },
      },
      async (job: DeliveryJob) => {
        if (job.channel === "email") {
          const apiKey = process.env.RESEND_API_KEY,
            from = process.env.REMINDER_FROM_EMAIL;
          if (!apiKey || !from)
            throw new DeliveryFailure("Configure Resend and sender address.");
          const { data, error } = await db.auth.admin.getUserById(job.owner_id);
          if (error || !data.user?.email || !data.user.email_confirmed_at)
            throw new DeliveryFailure("A verified account email is required.");
          let response: Response;
          try {
            response = await fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
                "Idempotency-Key": "routine-" + job.id,
              },
              body: JSON.stringify({
                from,
                to: [data.user.email],
                subject: job.payload.title,
                text:
                  job.payload.body +
                  "\n\n" +
                  (process.env.NEXT_PUBLIC_APP_URL ?? "") +
                  job.payload.deepLink,
              }),
              signal: AbortSignal.timeout(15000),
            });
          } catch {
            throw new DeliveryFailure(
              "Email request timed out; idempotent retry queued.",
              true,
            );
          }
          if (!response.ok)
            throw new DeliveryFailure(
              "Email provider returned " + response.status,
              response.status === 429 || response.status >= 500,
            );
          const payload = await response.json();
          return payload.id;
        }
        const tokenResult = await db
          .from("push_devices")
          .select("expo_token")
          .eq("owner_id", job.owner_id)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (tokenResult.error || !tokenResult.data)
          throw new DeliveryFailure("No registered push device.");
        let response: Response;
        try {
          response = await fetch("https://exp.host/--/api/v2/push/send", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(process.env.EXPO_ACCESS_TOKEN
                ? { Authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` }
                : {}),
            },
            body: JSON.stringify({
              to: tokenResult.data.expo_token,
              title: job.payload.title,
              body: job.payload.body,
              data: { deepLink: job.payload.deepLink },
              sound: "default",
            }),
            signal: AbortSignal.timeout(15000),
          });
        } catch {
          throw new DeliveryFailure(
            "Push delivery acknowledgement unavailable.",
            false,
            true,
          );
        }
        if (!response.ok)
          throw new DeliveryFailure(
            "Push provider returned " + response.status,
            response.status === 429,
          );
        const payload = await response.json();
        if (payload.data?.status !== "ok")
          throw new DeliveryFailure(
            payload.data?.message ?? "Push rejected",
            payload.data?.details?.error === "MessageRateExceeded",
          );
        return payload.data.id;
      },
    );
    return Response.json({ processed: result.length, results: result });
  } catch {
    return Response.json(
      {
        error:
          "Dispatch failed. Inspect server-side job status; uncertain deliveries are not retried automatically.",
      },
      { status: 500 },
    );
  }
}

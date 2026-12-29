import { afterQuietHours } from "@routine/core";
export interface DeliveryJob {
  id: string;
  owner_id: string;
  channel: "email" | "push";
  dedupe_key: string;
  attempts: number;
  initial_attempt_at?: string;
  payload: { title: string; body: string; kind: string; deepLink: string };
}
export interface DeliveryStore {
  allowed?: (id: string) => Promise<boolean>;
  claim(): Promise<DeliveryJob[]>;
  preference(owner: string): Promise<{
    timezone: string;
    quiet_start: string;
    quiet_end: string;
    preferences: Record<string, unknown>;
  } | null>;
  update(id: string, patch: Record<string, unknown>): Promise<void>;
}
export class DeliveryFailure extends Error {
  constructor(
    message: string,
    public retryable = false,
    public uncertain = false,
  ) {
    super(message);
  }
}
export async function dispatchReminders(
  store: DeliveryStore,
  send: (job: DeliveryJob) => Promise<string>,
  now = new Date(),
) {
  const results: { id: string; status: string }[] = [];
  for (const job of await store.claim()) {
    try {
      if (store.allowed && !(await store.allowed(job.id))) {
        await store.update(job.id, {
          status: "cancelled",
          error: "Sharing revoked or membership removed",
        });
        results.push({ id: job.id, status: "cancelled" });
        continue;
      }
      if (
        job.channel === "email" &&
        job.attempts > 1 &&
        job.initial_attempt_at &&
        +now - Date.parse(job.initial_attempt_at) > 23 * 3600000
      ) {
        await store.update(job.id, {
          status: "cancelled",
          error: "Retry window expired. Review delivery before rescheduling.",
        });
        results.push({ id: job.id, status: "cancelled" });
        continue;
      }
      const prefs = await store.preference(job.owner_id);
      if (
        !prefs ||
        prefs.preferences[job.payload.kind] !== true ||
        (Array.isArray(prefs.preferences.channels) &&
          !prefs.preferences.channels.includes(job.channel))
      ) {
        await store.update(job.id, {
          status: "cancelled",
          error: "Reminder type disabled",
        });
        results.push({ id: job.id, status: "cancelled" });
        continue;
      }
      const allowed = afterQuietHours(
        now,
        prefs.timezone,
        prefs.quiet_start.slice(0, 5),
        prefs.quiet_end.slice(0, 5),
      );
      if (+allowed > +now) {
        await store.update(job.id, {
          status: "pending",
          scheduled_for: allowed.toISOString(),
          claimed_at: null,
          attempts: Math.max(0, job.attempts - 1),
          initial_attempt_at: job.attempts <= 1 ? null : job.initial_attempt_at,
        });
        results.push({ id: job.id, status: "deferred" });
        continue;
      }
      const delivery = await send(job);
      await store.update(job.id, {
        status: "sent",
        sent_at: now.toISOString(),
        delivery_id: delivery,
        error: null,
      });
      results.push({ id: job.id, status: "sent" });
    } catch (error) {
      const failure =
        error instanceof DeliveryFailure
          ? error
          : new DeliveryFailure((error as Error).message, false, true);
      await store.update(job.id, {
        status: failure.uncertain
          ? "sending"
          : failure.retryable && job.attempts < 4
            ? "failed"
            : "cancelled",
        error: failure.uncertain
          ? "Delivery uncertain. Review before retrying: " + failure.message
          : failure.message,
        scheduled_for: new Date(
          +now + Math.min(3600, 60 * 2 ** job.attempts) * 1000,
        ).toISOString(),
      });
      results.push({
        id: job.id,
        status: failure.uncertain ? "uncertain" : "failed",
      });
    }
  }
  return results;
}

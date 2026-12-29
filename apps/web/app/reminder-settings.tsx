"use client";
import { useState, useEffect, useRef } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { planReminders, type State } from "@routine/core";
import type { Update } from "./components";
export default function ReminderSettings({
  backend,
  state,
  update,
  visible,
}: {
  backend: SupabaseClient | null;
  state: State;
  update: Update;
  visible: boolean;
}) {
  const [error, setError] = useState(""),
    [permission, setPermission] = useState("default"),
    [jobs, setJobs] = useState<
      { id: string; status: string; scheduled_for: string; error?: string }[]
    >([]);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
    const tick = () => {
      const s = latest.current,
        now = new Date();
      if (!("Notification" in window) || Notification.permission !== "granted")
        return;
      for (const r of planReminders(s, new Date(+now - 90000), now).filter(
        (r) => r.channel === "local",
      )) {
        new Notification(r.title, { body: r.body, tag: r.id });
        update((current) => ({
          ...current,
          planning: {
            ...current.planning,
            remindersSeen: Array.from(
              new Set([...current.planning.remindersSeen, r.id]),
            ),
          },
        }));
      }
    };
    const timer = setInterval(tick, 15000);
    return () => clearInterval(timer);
  }, []);
  async function schedule() {
    if (!backend) {
      setError("Connect Supabase and sign in for scheduled email or push.");
      return;
    }
    try {
      const {
        data: { user },
      } = await backend.auth.getUser();
      if (!user) throw Error("Sign in first.");
      const prefs = await backend.from("notification_preferences").upsert({
        owner_id: user.id,
        timezone: state.profile.timezone,
        quiet_start: state.profile.quietStart,
        quiet_end: state.profile.quietEnd,
        preferences: state.planning.notificationPrefs,
      });
      if (prefs.error) throw prefs.error;
      const reminders = planReminders(
        state,
        new Date(Date.now() + 60000),
        new Date(Date.now() + 7 * 86400000),
      ).filter((r) => r.channel !== "local");
      for (const r of reminders) {
        const result = await backend.rpc("enqueue_reminder", {
          claimed_owner: user.id,
          reminder_key: r.id,
          scheduled: r.at,
          delivery_channel: r.channel,
          content: {
            title: r.title,
            body: r.body,
            kind: r.kind,
            deepLink: r.deepLink,
          },
        });
        if (result.error) throw result.error;
      }
      const result = await backend
        .from("reminder_jobs")
        .select("id,status,scheduled_for,error")
        .order("scheduled_for", { ascending: false })
        .limit(30);
      if (result.error) throw result.error;
      setJobs(result.data);
      setError(
        `${reminders.length} future reminders registered. Delivery needs the configured server worker and provider.`,
      );
    } catch (e) {
      setError((e as { message: string }).message);
    }
  }
  if (!visible) return null;
  const prefs = state.planning.notificationPrefs;
  return (
    <section className="card padded">
      <h2>Reminders, with manners</h2>
      <p>
        Quiet hours: {state.profile.quietStart}–{state.profile.quietEnd} ·{" "}
        {state.profile.timezone}. Choose one channel to avoid duplicate
        reminders. Browser-local alerts require the app to be open.
      </p>
      <div className="module-toggles">
        {(["routine", "events", "streak", "circle", "groceries"] as const).map(
          (kind) => (
            <button
              key={kind}
              className={prefs[kind] ? "enabled" : ""}
              onClick={() =>
                update((s) => ({
                  ...s,
                  planning: {
                    ...s.planning,
                    notificationPrefs: {
                      ...s.planning.notificationPrefs,
                      [kind]: !s.planning.notificationPrefs[kind],
                    },
                  },
                }))
              }
            >
              {kind}
              {prefs[kind] ? " ✓" : ""}
            </button>
          ),
        )}
      </div>
      <label className="field">
        Reminder channel
        <select
          value={prefs.channels[0] ?? "local"}
          onChange={(e) =>
            update((s) => ({
              ...s,
              planning: {
                ...s.planning,
                notificationPrefs: {
                  ...s.planning.notificationPrefs,
                  channels: [e.target.value as "local"],
                },
              },
            }))
          }
        >
          <option value="local">Local browser alerts</option>
          <option value="email">Email</option>
          <option value="push">Mobile push</option>
        </select>
      </label>
      <div className="button-row">
        <button
          className="button secondary"
          onClick={async () => {
            if (!("Notification" in window)) {
              setError("This browser does not support notifications.");
              return;
            }
            setPermission(await Notification.requestPermission());
          }}
        >
          Allow browser alerts · {permission}
        </button>
        <button className="button secondary" onClick={schedule}>
          Register next 7 days on server
        </button>
      </div>
      {error && <p role="status">{error}</p>}
      <details>
        <summary>Upcoming alerts</summary>
        {planReminders(state, new Date(), new Date(Date.now() + 7 * 86400000))
          .slice(0, 30)
          .map((r) => (
            <p key={r.id}>
              {r.title} · {new Date(r.at).toLocaleString()} · {r.channel}
            </p>
          ))}
      </details>
      {jobs.map((j) => (
        <div className="list-row" key={j.id}>
          <span>{j.status}</span>
          <small className="grow">
            {new Date(j.scheduled_for).toLocaleString()}
          </small>
          <small>{j.error}</small>
          {["pending", "failed"].includes(j.status) && (
            <button
              className="text-button"
              onClick={async () => {
                await backend?.from("reminder_jobs").delete().eq("id", j.id);
                setJobs((v) => v.filter((x) => x.id !== j.id));
              }}
            >
              Cancel
            </button>
          )}
        </div>
      ))}
    </section>
  );
}

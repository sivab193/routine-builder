"use client";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { State } from "@routine/core";
import { EntryForm, Input } from "./components";
export default function PublicSharing({
  backend,
  state,
}: {
  backend: SupabaseClient | null;
  state: State;
}) {
  const [slug, setSlug] = useState(""),
    [published, setPublished] = useState<
      { id: string; title: string; event_id: string }[]
    >([]),
    [error, setError] = useState("");
  async function refresh() {
    if (!backend) throw Error("Connect Supabase first.");
    const {
      data: { user },
    } = await backend.auth.getUser();
    if (!user) throw Error("Sign in first.");
    const profile = await backend
      .from("profiles")
      .select("username")
      .eq("id", user.id)
      .single();
    if (profile.error) throw profile.error;
    setSlug(profile.data.username ?? "");
    const rows = await backend
      .from("public_countdowns")
      .select("id,title,event_id");
    if (rows.error) throw rows.error;
    setPublished(rows.data);
  }
  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      setError("");
    } catch (e) {
      setError((e as { message: string }).message);
    }
  }
  return (
    <section className="card padded">
      <h2>Your public moments</h2>
      <p>
        Creating a public profile exposes your display name and username. Only
        events you explicitly publish below are copied to it. Routine logs,
        check-ins and circle data stay private.
      </p>
      <EntryForm
        title="Choose a public username"
        onSave={async (f) => {
          if (!backend) throw Error("Connect Supabase first.");
          const result = await backend.rpc("set_username", {
            slug: String(f.get("slug")).trim(),
          });
          if (result.error) throw result.error;
          await refresh();
        }}
      >
        <Input
          label="Public username"
          name="slug"
          value={slug}
          placeholder="your-name"
        />
      </EntryForm>
      <button className="text-button" onClick={() => void run(refresh)}>
        Refresh public profile
      </button>
      {slug && (
        <p>
          <a href={"/" + slug} target="_blank" rel="noreferrer">
            Open /{slug} ↗
          </a>
        </p>
      )}
      {state.events.map((event) => (
        <div className="list-row" key={event.id}>
          <strong className="grow">{event.title}</strong>
          <button
            className="button secondary"
            onClick={() =>
              void run(async () => {
                if (!backend) throw Error("Connect Supabase first.");
                if (
                  !confirm(
                    "Publish " +
                      event.title +
                      "? Anyone will be able to see its title, date, timezone and your display name on your profile.",
                  )
                )
                  return;
                const result = await backend.rpc("publish_countdown", {
                  event_key: event.id,
                  event_title: event.title,
                  event_at: event.at,
                  event_timezone: event.timezone,
                  event_recurrence: event.recurrence,
                  event_category: event.category,
                });
                if (result.error) throw result.error;
                await refresh();
              })
            }
          >
            {published.some((p) => p.event_id === event.id)
              ? "Update public copy"
              : "Publish event"}
          </button>
        </div>
      ))}
      {published.map((p) => (
        <div className="list-row" key={p.id}>
          <span className="grow">Public: {p.title}</span>
          <button
            className="text-button"
            onClick={() =>
              void run(async () => {
                const r = await backend!
                  .from("public_countdowns")
                  .delete()
                  .eq("id", p.id);
                if (r.error) throw r.error;
                await refresh();
              })
            }
          >
            Unpublish
          </button>
        </div>
      ))}
      <button
        className="text-button"
        onClick={() =>
          void run(async () => {
            if (!backend) throw Error("Sign in first.");
            if (
              !confirm(
                "Remove your public profile and all published countdown copies? Private events stay intact.",
              )
            )
              return;
            const r = await backend.rpc("unpublish_profile");
            if (r.error) throw r.error;
            await refresh();
          })
        }
      >
        Remove public profile and all copies
      </button>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </section>
  );
}

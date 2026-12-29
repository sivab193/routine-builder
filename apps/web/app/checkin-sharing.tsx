"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { State } from "@routine/core";
export default function CheckinSharing({
  backend,
  state,
}: {
  backend: SupabaseClient | null;
  state: State;
}) {
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]),
    [selected, setSelected] = useState<string[]>([]),
    [error, setError] = useState(""),
    [received, setReceived] = useState<
      {
        id: string;
        place_label: string;
        note: string;
        expires_at: string;
        precision: string;
      }[]
    >([]);
  async function load() {
    if (!backend) return;
    const {
      data: { user },
    } = await backend.auth.getUser();
    if (!user) return;
    const circles = await backend.from("circles").select("id");
    if (circles.error) throw circles.error;
    const all = new Map<string, { id: string; name: string }>();
    for (const c of circles.data) {
      const r = await backend.rpc("circle_people", { target: c.id });
      if (r.error) throw r.error;
      for (const member of r.data)
        if (member.user_id !== user.id)
          all.set(member.user_id, {
            id: member.user_id,
            name: member.name || "Circle member",
          });
    }
    setPeople([...all.values()]);
    const rows = await backend
      .from("checkins")
      .select("id,place_label,note,expires_at,precision")
      .neq("owner_id", user.id);
    if (rows.error) throw rows.error;
    setReceived(rows.data);
  }
  useEffect(() => {
    if (backend) void load().catch((e) => setError(e.message));
  }, [backend]);
  if (!backend) return null;
  async function share(id: string, audience: string[]) {
    try {
      const local = state.checkins.find((c) => c.id === id)!;
      const {
        data: { user },
      } = await backend!.auth.getUser();
      if (!user) throw Error("Sign in first.");
      const row = await backend!.from("checkins").upsert({
        id: local.id,
        owner_id: user.id,
        precision: local.precision,
        place_label: local.label,
        note: local.note,
        lat: local.precision === "label" ? null : local.lat,
        lng: local.precision === "label" ? null : local.lng,
        expires_at: local.expiresAt,
      });
      if (row.error) throw row.error;
      const r = await backend!.rpc("share_checkin", {
        target: id,
        recipients: audience,
      });
      if (r.error) throw r.error;
      setError(
        audience.length
          ? "Check-in shared only with the selected people."
          : "Check-in sharing revoked.",
      );
    } catch (e) {
      setError((e as { message: string }).message);
    }
  }
  return (
    <section className="card padded">
      <div className="section-title">
        <h2>Check-ins you choose to share</h2>
        <button
          className="text-button"
          onClick={() => void load().catch((e) => setError(e.message))}
        >
          Refresh check-ins
        </button>
      </div>
      <p>
        Choose recipients for each update. No location history is shared. Exact
        coordinates are included only when you chose exact precision at check-in
        time.
      </p>
      <div className="module-toggles">
        {people.map((p) => (
          <button
            className={selected.includes(p.id) ? "enabled" : ""}
            key={p.id}
            onClick={() =>
              setSelected((v) =>
                v.includes(p.id) ? v.filter((id) => id !== p.id) : [...v, p.id],
              )
            }
          >
            {p.name}
            {selected.includes(p.id) ? " ✓" : ""}
          </button>
        ))}
      </div>
      {state.checkins
        .filter((c) => Date.parse(c.expiresAt) > Date.now())
        .map((c) => (
          <div className="list-row" key={c.id}>
            <div className="grow">
              <strong>{c.label}</strong>
              <p>
                {c.precision} · expires {new Date(c.expiresAt).toLocaleString()}
              </p>
            </div>
            <button
              className="button secondary"
              disabled={!selected.length}
              onClick={() => {
                if (
                  confirm(
                    `Share ${c.label} (${c.precision}) with ${selected.length} selected people until ${new Date(c.expiresAt).toLocaleString()}?`,
                  )
                )
                  void share(c.id, selected);
              }}
            >
              Share this check-in
            </button>
            <button
              className="text-button"
              onClick={() => void share(c.id, [])}
            >
              Revoke audience
            </button>
          </div>
        ))}
      <h3>Updates shared with you</h3>
      {received
        .filter((c) => Date.parse(c.expires_at) > Date.now())
        .map((c) => (
          <div key={c.id} className="list-row">
            <div className="grow">
              <strong>{c.place_label}</strong>
              <p>
                {c.note} · {c.precision}
              </p>
            </div>
            <small>Until {new Date(c.expires_at).toLocaleTimeString()}</small>
          </div>
        ))}
      {error && <p role="status">{error}</p>}
    </section>
  );
}

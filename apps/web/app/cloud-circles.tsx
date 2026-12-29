"use client";
import { useState, useEffect } from "react";
import ActivityDiscussion from "./activity-discussion";
import type { SupabaseClient } from "@supabase/supabase-js";
import { modules, type Grant, type Module, type Workout } from "@routine/core";
import {
  Users,
  RefreshCw,
  ShieldCheck,
  Plus,
  Link,
  Send,
  LogOut,
} from "lucide-react";
type Circle = { id: string; name: string; owner_id: string };
type Activity = {
  id: string;
  module: Module;
  summary: { title?: string; exercises?: number; date?: string };
  created_at: string;
  owner_id: string;
};
export default function CloudCircles({
  backend,
  workouts,
  notify,
}: {
  backend: SupabaseClient | null;
  workouts: Workout[];
  notify: (s: string) => void;
}) {
  const [circles, setCircles] = useState<Circle[]>([]),
    [selected, setSelected] = useState(""),
    [user, setUser] = useState(""),
    [name, setName] = useState(""),
    [invite, setInvite] = useState(""),
    [newInvite, setNewInvite] = useState(""),
    [feed, setFeed] = useState<Activity[]>([]),
    [grants, setGrants] = useState<
      { id: string; module: Module; detail: string; level: string }[]
    >([]),
    [members, setMembers] = useState<
      { user_id: string; name: string; role: string }[]
    >([]),
    [busy, setBusy] = useState(false);
  const [nudgeModules, setNudgeModules] = useState<Record<string, string>>({});
  async function run(fn: () => Promise<void>) {
    if (!backend) {
      notify("Configure Supabase and sign in to connect your circles.");
      return;
    }
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify(
        (e as { message?: string }).message ?? "Could not reach your circles.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    if (!backend) return;
    const {
      data: { user },
    } = await backend.auth.getUser();
    setUser(user?.id ?? "");
    if (!user) return;
    const result = await backend.from("circles").select("id,name,owner_id");
    if (result.error) throw result.error;
    setCircles(result.data);
    if (!selected && result.data[0]) setSelected(result.data[0].id);
  }
  async function load() {
    if (!backend || !selected) return;
    const results = await Promise.all([
      backend
        .from("activity")
        .select("*")
        .eq("circle_id", selected)
        .order("created_at", { ascending: false })
        .limit(30),
      backend
        .from("share_grants")
        .select("*")
        .eq("circle_id", selected)
        .is("scope_id", null)
        .is("revoked_at", null),
      backend.rpc("circle_people", { target: selected }),
    ]);
    for (const r of results) if (r.error) throw r.error;
    setFeed(results[0].data ?? []);
    setGrants(results[1].data ?? []);
    setMembers(results[2].data ?? []);
  }
  useEffect(() => {
    if (backend) run(refresh);
  }, [backend]);
  useEffect(() => {
    if (backend && selected) run(load);
  }, [selected]);
  useEffect(() => {
    if (!backend || !selected) return;
    const channel = backend
      .channel("circle-" + selected)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "activity",
          filter: `circle_id=eq.${selected}`,
        },
        () => run(load),
      )
      .subscribe();
    return () => {
      void backend.removeChannel(channel);
    };
  }, [backend, selected]);
  async function permission(module: Module, level: string) {
    await run(async () => {
      if (!backend) return;
      if (level !== "private") {
        const circle = circles.find((c) => c.id === selected);
        if (
          !confirm(
            `${circle?.name} will see ${module} summaries${level === "nudge" ? " and may nudge you" : ""}. Other modules stay private. Allow this?`,
          )
        )
          return;
      }
      const result = await backend.rpc("set_share_grant", {
        target_circle: selected,
        target_module: module,
        access_level: level,
        detail_level: "summary",
      });
      if (result.error) throw result.error;
      await load();
      notify("Sharing choices saved on the server.");
    });
  }
  if (!backend) return null;
  return (
    <section className="card padded connected-circles">
      <div className="section-title">
        <h2>Connected circles</h2>
        <button
          className="text-button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await refresh();
              await load();
            })
          }
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>
      <p>
        Account-based circles use server permissions. Local drafts below are
        never sent automatically.
      </p>
      {!user ? (
        <p className="notice">
          Sign in from your profile to create or join connected circles.
        </p>
      ) : (
        <>
          <div className="form-grid">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const r = await backend
                    .from("circles")
                    .insert({ name: name.trim(), owner_id: user })
                    .select()
                    .single();
                  if (r.error) throw r.error;
                  setSelected(r.data.id);
                  setName("");
                  await refresh();
                  notify("Circle created. Nothing shared by default.");
                });
              }}
            >
              <label className="field">
                Create circle
                <input
                  value={name}
                  required
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your people"
                />
              </label>
              <button
                className="button secondary"
                style={{ marginTop: 12 }}
                disabled={busy}
              >
                <Plus size={15} />
                Create
              </button>
            </form>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const r = await backend.rpc("join_circle", {
                    invite: invite.trim(),
                  });
                  if (r.error) throw r.error;
                  setSelected(r.data);
                  setInvite("");
                  await refresh();
                  notify("Joined. Your data stays private until you share.");
                });
              }}
            >
              <label className="field">
                Have an invite code?
                <input
                  value={invite}
                  required
                  onChange={(e) => setInvite(e.target.value)}
                  placeholder="Paste invite code"
                />
              </label>
              <button
                className="button secondary"
                style={{ marginTop: 12 }}
                disabled={busy}
              >
                <Users size={15} />
                Join
              </button>
            </form>
          </div>
          <div className="tabs">
            {circles.map((c) => (
              <button
                key={c.id}
                className={selected === c.id ? "selected" : ""}
                onClick={() => {
                  setSelected(c.id);
                  setNewInvite("");
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          {selected && (
            <>
              <div className="section-title">
                <h3>Your sharing choices · summaries only</h3>
                {circles.find((c) => c.id === selected)?.owner_id === user ? (
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const r = await backend
                          .from("circle_invites")
                          .insert({ circle_id: selected, created_by: user })
                          .select("id")
                          .single();
                        if (r.error) throw r.error;
                        setNewInvite(r.data.id);
                      })
                    }
                  >
                    <Link size={15} />
                    Create invite
                  </button>
                ) : (
                  <button
                    className="text-button"
                    onClick={() =>
                      run(async () => {
                        if (
                          !confirm(
                            "Leave this circle? Your grants will be revoked.",
                          )
                        )
                          return;
                        const r = await backend
                          .from("circle_members")
                          .delete()
                          .eq("circle_id", selected)
                          .eq("user_id", user);
                        if (r.error) throw r.error;
                        setSelected("");
                        await refresh();
                        notify("Left circle. Sharing revoked.");
                      })
                    }
                  >
                    <LogOut size={14} />
                    Leave
                  </button>
                )}
              </div>
              {newInvite && (
                <div
                  className="notice"
                  style={{ overflowWrap: "anywhere", display: "block" }}
                >
                  Invite code (expires in 7 days, max 10 uses):{" "}
                  <code>{newInvite}</code>
                  <button
                    className="text-button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(newInvite);
                      notify("Invite code copied.");
                    }}
                  >
                    Copy code
                  </button>
                </div>
              )}
              <div className="cloud-sharing">
                {modules
                  .filter((m) => !["custom", "travel"].includes(m))
                  .map((module) => (
                    <label className="list-row" key={module}>
                      <span className="grow">
                        {module.charAt(0).toUpperCase() + module.slice(1)}
                      </span>
                      <select
                        aria-label={`${module} connected sharing`}
                        value={
                          grants.find((g) => g.module === module)?.level ??
                          "private"
                        }
                        disabled={busy}
                        onChange={(e) => permission(module, e.target.value)}
                      >
                        <option value="private">Only me</option>
                        <option value="view">View summary</option>
                        <option value="nudge">View + nudge</option>
                      </select>
                    </label>
                  ))}
              </div>
              <p className="field-note">
                Finance never appears in suggested presets. Full transactions
                and location history are never exposed here.
              </p>
              <div className="section-title spaced">
                <h3>People in this circle</h3>
                <span className="muted">{members.length} members</span>
              </div>
              {members.map((m) => (
                <div className="list-row" key={m.user_id}>
                  <Users size={16} />
                  <span className="grow">{m.name || "Circle member"}</span>
                  <small>{m.role}</small>
                  {m.user_id !== user && (
                    <>
                      <select
                        aria-label={`Nudge module for ${m.name || "member"}`}
                        value={nudgeModules[m.user_id] ?? "gym"}
                        onChange={(e) =>
                          setNudgeModules({
                            ...nudgeModules,
                            [m.user_id]: e.target.value,
                          })
                        }
                      >
                        {modules
                          .filter((m) => m !== "finance" && m !== "travel")
                          .map((module) => (
                            <option key={module}>{module}</option>
                          ))}
                      </select>
                      <button
                        className="text-button"
                        onClick={() =>
                          run(async () => {
                            const result = await backend.rpc("send_nudge", {
                              target_circle: selected,
                              recipient: m.user_id,
                              target_module: nudgeModules[m.user_id] ?? "gym",
                            });
                            if (result.error) throw result.error;
                            notify(
                              "Nudge saved. Quiet hours and one-per-day limits apply.",
                            );
                          })
                        }
                      >
                        Gentle nudge
                      </button>
                    </>
                  )}
                </div>
              ))}
              <div className="section-title spaced">
                <h3>Circle activity</h3>
              </div>
              {feed.length === 0 ? (
                <p className="muted">
                  A quiet corner for shared wins. Only granted summaries appear
                  here.
                </p>
              ) : (
                feed.map((a) => (
                  <div className="list-row" key={a.id}>
                    <ShieldCheck size={17} />
                    <div className="grow">
                      <strong>{a.summary.title ?? "A little win"}</strong>
                      <p>
                        {a.module} · {a.summary.exercises ?? 0} exercises ·{" "}
                        {a.summary.date}
                      </p>
                      <ActivityDiscussion
                        backend={backend}
                        activityId={a.id}
                        user={user}
                      />
                    </div>
                    <small>{new Date(a.created_at).toLocaleDateString()}</small>
                  </div>
                ))
              )}
              {!!workouts.length && (
                <div className="button-row">
                  <button
                    className="button secondary"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        const w = workouts[0];
                        if (
                          !confirm(
                            "Upload your latest workout privately and publish only its name, exercise count and date to this circle?",
                          )
                        )
                          return;
                        const saved = await backend
                          .from("module_records")
                          .upsert({
                            id: w.id,
                            owner_id: user,
                            module: "gym",
                            kind: "workout",
                            payload: w,
                            device_id: "web",
                          });
                        if (saved.error) throw saved.error;
                        const r = await backend.rpc("publish_workout", {
                          record: w.id,
                          target_circle: selected,
                        });
                        if (r.error) throw r.error;
                        await load();
                        notify("Workout summary shared with this circle.");
                      })
                    }
                  >
                    <Send size={15} />
                    Share latest workout summary
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

"use client";
import { useState, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { shiftDate, type State } from "@routine/core";
import { EntryForm, Input, Choice, value, number } from "./components";
type Challenge = {
  id: string;
  circle_id: string;
  title: string;
  module: string;
  target: number;
  starts_on: string;
  ends_on: string;
};
export default function Challenges({
  backend,
  state,
  today,
}: {
  backend: SupabaseClient | null;
  state: State;
  today: string;
}) {
  const [user, setUser] = useState(""),
    [circles, setCircles] = useState<{ id: string; name: string }[]>([]),
    [challenges, setChallenges] = useState<Challenge[]>([]),
    [members, setMembers] = useState<
      { challenge_id: string; user_id: string; progress: number }[]
    >([]),
    [error, setError] = useState("");
  async function load() {
    if (!backend) return;
    const {
      data: { session },
    } = await backend.auth.getSession();
    setUser(session?.user.id ?? "");
    if (!session) return;
    const results = await Promise.all([
      backend.from("circles").select("id,name"),
      backend.from("challenges").select("*"),
      backend.from("challenge_members").select("*"),
    ]);
    for (const r of results) if (r.error) throw r.error;
    setCircles(results[0].data ?? []);
    setChallenges(results[1].data ?? []);
    setMembers(results[2].data ?? []);
  }
  useEffect(() => {
    if (backend) void load().catch((e) => setError(e.message));
  }, [backend]);
  if (!backend) return null;
  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      await load();
      setError("");
    } catch (e) {
      setError((e as { message: string }).message);
    }
  }
  return (
    <section className="module-extension">
      <div className="section-title spaced">
        <h2>Circle challenges</h2>
        <button className="text-button" onClick={() => run(load)}>
          Refresh challenges
        </button>
      </div>
      <p className="field-note">
        Joining shares only your challenge progress with this circle. Finance
        challenges share percentages; transactions and amounts stay private.
      </p>
      {!!circles.length && (
        <EntryForm
          title="A shared goal"
          button="Create challenge"
          onSave={(f) => {
            const module = value(f, "module"),
              target = module === "finance" ? 100 : number(f, "target");
            void run(async () => {
              const r = await backend!.from("challenges").insert({
                circle_id: circles.find((c) => c.name === value(f, "circle"))!
                  .id,
                creator_id: user,
                title: value(f, "title"),
                module,
                target,
                starts_on: value(f, "start"),
                ends_on: value(f, "end"),
              });
              if (r.error) throw r.error;
            });
          }}
        >
          <Input label="Challenge title" name="title" />
          <Choice
            label="Challenge circle"
            name="circle"
            values={circles.map((c) => c.name)}
          />
          <Choice
            label="Challenge module"
            name="module"
            values={["gym", "meals", "custom", "finance"]}
          />
          <Input
            label="Challenge target (finance uses 100%)"
            name="target"
            type="number"
            min={1}
            value={10}
          />
          <Input
            label="Challenge start"
            name="start"
            type="date"
            value={today}
          />
          <Input
            label="Challenge end"
            name="end"
            type="date"
            value={shiftDate(today, 30)}
          />
        </EntryForm>
      )}
      <div className="cards-grid">
        {challenges.map((c) => {
          const joined = members.find(
            (m) => m.challenge_id === c.id && m.user_id === user,
          );
          return (
            <section className="card padded" key={c.id}>
              <h3>{c.title}</h3>
              <p>
                {c.module} · {c.starts_on} → {c.ends_on} · goal {c.target}
                {c.module === "finance" ? "%" : ""}
              </p>
              {!joined ? (
                <button
                  className="button secondary"
                  onClick={() =>
                    run(async () => {
                      if (
                        !confirm(
                          "Join and share your progress for this challenge with its circle?",
                        )
                      )
                        return;
                      const r = await backend!
                        .from("challenge_members")
                        .insert({
                          challenge_id: c.id,
                          user_id: user,
                          progress: 0,
                        });
                      if (r.error) throw r.error;
                    })
                  }
                >
                  Join & share progress
                </button>
              ) : (
                <>
                  <EntryForm
                    title="Your challenge progress"
                    button="Share progress"
                    onSave={(f) =>
                      void run(async () => {
                        const r = await backend!.rpc("update_challenge", {
                          target: c.id,
                          progress_value: number(f, "progress"),
                        });
                        if (r.error) throw r.error;
                      })
                    }
                  >
                    <Input
                      label={`Progress for ${c.title}`}
                      name="progress"
                      type="number"
                      value={joined.progress}
                    />
                  </EntryForm>
                  <button
                    className="text-button"
                    onClick={() =>
                      run(async () => {
                        const r = await backend!
                          .from("challenge_members")
                          .delete()
                          .eq("challenge_id", c.id)
                          .eq("user_id", user);
                        if (r.error) throw r.error;
                      })
                    }
                  >
                    Leave and remove my progress
                  </button>
                </>
              )}
              <div className="challenge-board">
                {members
                  .filter((m) => m.challenge_id === c.id)
                  .sort((a, b) => b.progress - a.progress)
                  .map((m, i) => (
                    <div key={m.user_id} className="list-row">
                      <span>{i + 1}</span>
                      <span className="grow">
                        {m.user_id === user ? "You" : "Circle participant"}
                      </span>
                      <strong>
                        {m.progress} / {c.target}
                      </strong>
                    </div>
                  ))}
              </div>
            </section>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
    </section>
  );
}

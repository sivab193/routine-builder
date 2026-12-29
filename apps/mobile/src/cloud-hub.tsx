import { useEffect, useRef, useState } from "react";
import { View, Text, Alert, Share, Linking } from "react-native";
import { modules, shiftDate, type State, type Module } from "@routine/core";
import { backend } from "./cloud";
import { NativeButton, NativeForm, native } from "./forms";
type Circle = { id: string; name: string; owner_id: string };
type Person = { user_id: string; name: string; role: string };
type Activity = {
  id: string;
  owner_id: string;
  module: string;
  summary: { title?: string; date?: string };
};
type Grant = { module: string; level: string; detail: string };
type Challenge = {
  id: string;
  title: string;
  circle_id: string;
  module: string;
  target: number;
  starts_on: string;
  ends_on: string;
};
type Member = { challenge_id: string; user_id: string; progress: number };
type Published = { id: string; title: string; event_id: string };
type Received = {
  id: string;
  place_label: string;
  note: string;
  expires_at: string;
  precision: string;
};
async function checked<T extends { error: unknown; data: unknown }>(
  result: PromiseLike<T>,
) {
  const r = await result;
  if (r.error) throw r.error;
  return r as T & { data: NonNullable<T["data"]> };
}
function confirm(title: string, body: string, destructive = false) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      title,
      body,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Continue",
          style: destructive ? "destructive" : "default",
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}
export default function CloudHub({
  state,
  today,
}: {
  state: State;
  today: string;
}) {
  const [user, setUser] = useState(""),
    [section, setSection] = useState("Circles"),
    [circles, setCircles] = useState<Circle[]>([]),
    [selected, setSelected] = useState(""),
    [people, setPeople] = useState<Person[]>([]),
    [allPeople, setAllPeople] = useState<Person[]>([]),
    [grants, setGrants] = useState<Grant[]>([]),
    [feed, setFeed] = useState<Activity[]>([]),
    [challenges, setChallenges] = useState<Challenge[]>([]),
    [members, setMembers] = useState<Member[]>([]),
    [published, setPublished] = useState<Published[]>([]),
    [received, setReceived] = useState<Received[]>([]),
    [audience, setAudience] = useState<string[]>([]),
    [slug, setSlug] = useState(""),
    [invites, setInvites] = useState<
      { id: string; expires_at: string; revoked_at: string | null }[]
    >([]),
    [error, setError] = useState("");
  const account = useRef(""),
    selection = useRef("");
  selection.current = selected;
  function clear() {
    setCircles([]);
    setSelected("");
    setPeople([]);
    setAllPeople([]);
    setGrants([]);
    setFeed([]);
    setChallenges([]);
    setMembers([]);
    setPublished([]);
    setReceived([]);
    setAudience([]);
    setInvites([]);
    setSlug("");
    setError("");
  }
  async function refresh() {
    if (!backend || !account.current) return;
    const id = account.current;
    const [c, h, m, p, r, profile] = await Promise.all([
      checked(backend.from("circles").select("id,name,owner_id")),
      checked(backend.from("challenges").select("*")),
      checked(backend.from("challenge_members").select("*")),
      checked(
        backend
          .from("public_countdowns")
          .select("id,title,event_id")
          .eq("owner_id", id),
      ),
      checked(
        backend
          .from("checkins")
          .select("id,place_label,note,expires_at,precision")
          .neq("owner_id", id),
      ),
      checked(
        backend.from("profiles").select("username").eq("id", id).single(),
      ),
    ]);
    const people = new Map<string, Person>();
    for (const circle of c.data) {
      const row = await checked(
        backend.rpc("circle_people", { target: circle.id }),
      );
      for (const person of row.data as Person[])
        if (person.user_id !== id) people.set(person.user_id, person);
    }
    if (account.current !== id) return;
    setCircles(c.data);
    setChallenges(h.data);
    setMembers(m.data);
    setPublished(p.data);
    setReceived(r.data);
    setSlug(profile.data.username ?? "");
    setAllPeople([...people.values()]);
    setSelected((s) =>
      c.data.some((x) => x.id === s) ? s : (c.data[0]?.id ?? ""),
    );
  }
  async function loadCircle() {
    if (!backend || !selected) return;
    const id = account.current,
      target = selected;
    const [p, g, f, i] = await Promise.all([
      checked(backend.rpc("circle_people", { target })),
      checked(
        backend
          .from("share_grants")
          .select("module,level,detail")
          .eq("owner_id", id)
          .eq("circle_id", target)
          .is("scope_id", null)
          .is("revoked_at", null),
      ),
      checked(
        backend
          .from("activity")
          .select("id,owner_id,module,summary")
          .eq("circle_id", target)
          .order("created_at", { ascending: false })
          .limit(30),
      ),
      checked(
        backend
          .from("circle_invites")
          .select("id,expires_at,revoked_at")
          .eq("circle_id", target),
      ),
    ]);
    if (account.current !== id || selection.current !== target) return;
    setPeople(p.data);
    setGrants(g.data);
    setFeed(f.data);
    setInvites(i.data);
  }
  async function run(fn: () => Promise<unknown>) {
    const id = account.current;
    try {
      if (!backend) throw Error("Configure Supabase first.");
      const {
        data: { user },
      } = await backend.auth.getUser();
      if (!id || user?.id !== id)
        throw Error("Sign in to your current account first.");
      await fn();
      if (account.current !== id) return;
      await refresh();
      await loadCircle();
      setError("");
      return true;
    } catch (e) {
      if (account.current === id) setError((e as Error).message);
      return false;
    }
  }
  async function form(fn: () => Promise<unknown>) {
    if (!(await run(fn)))
      throw Error(
        "Cloud action did not complete. Check the connection message.",
      );
  }
  useEffect(() => {
    if (!backend) return;
    let active = true;
    const bind = (id: string) => {
      if (!active || account.current === id) return;
      account.current = id;
      setUser(id);
      clear();
      if (id)
        setTimeout(() => {
          void refresh().catch((e) => {
            if (active && account.current === id) setError(e.message);
          });
        }, 0);
    };
    void backend.auth
      .getSession()
      .then((r) => bind(r.data.session?.user.id ?? ""));
    const { data } = backend.auth.onAuthStateChange((_event, session) =>
      bind(session?.user.id ?? ""),
    );
    return () => {
      active = false;
      account.current = "";
      data.subscription.unsubscribe();
    };
  }, []);
  useEffect(() => {
    setPeople([]);
    setGrants([]);
    setFeed([]);
    setInvites([]);
    if (selected) void loadCircle().catch((e) => setError(e.message));
  }, [selected, user]);
  if (!backend || !user)
    return (
      <View style={native.card}>
        <Text style={native.heading}>Connected circles & sharing</Text>
        <Text style={native.muted}>
          Configure Supabase and sign in. Every module stays private until you
          choose to share it.
        </Text>
      </View>
    );
  return (
    <View style={native.card}>
      <Text style={native.heading}>Your connected workspace</Text>
      <View style={native.wrap}>
        {["Circles", "Check-ins", "Challenges", "Public moments"].map((s) => (
          <NativeButton
            key={s}
            text={(section === s ? "✓ " : "") + s}
            onPress={() => setSection(s)}
          />
        ))}
      </View>
      <NativeButton
        text="Refresh connected records"
        onPress={() => void run(async () => {})}
      />
      {section === "Circles" && (
        <>
          <NativeForm
            title="Create a private circle"
            fields={[{ key: "name", label: "Circle name" }]}
            onSave={(v) =>
              form(async () => {
                await checked(
                  backend!
                    .from("circles")
                    .insert({ owner_id: user, name: v.name }),
                );
              })
            }
          />
          <NativeForm
            title="Join by invitation"
            fields={[{ key: "code", label: "Invite code" }]}
            onSave={(v) =>
              form(async () => {
                await checked(
                  backend!.rpc("join_circle", { invite: v.code.trim() }),
                );
              })
            }
          />
          <View style={native.wrap}>
            {circles.map((c) => (
              <NativeButton
                key={c.id}
                text={(selected === c.id ? "✓ " : "") + c.name}
                onPress={() => setSelected(c.id)}
              />
            ))}
          </View>
          {!!selected && (
            <>
              <Text style={native.heading}>Sharing matrix · summaries</Text>
              <Text style={native.muted}>
                Membership grants nothing by default. Finance requires its own
                explicit choice; location is always a separate per-update
                audience. Scoped grocery access is managed with its shared list.
              </Text>
              {modules.map((m) => (
                <View key={m} style={{ marginVertical: 8 }}>
                  <Text style={native.text}>
                    {m}:{" "}
                    {grants.find((g) => g.module === m)?.level ?? "private"}
                  </Text>
                  <View style={native.wrap}>
                    {["private", "view", "nudge"].map((level) => (
                      <NativeButton
                        key={level}
                        text={level}
                        onPress={() =>
                          void run(async () => {
                            if (
                              level !== "private" &&
                              !(await confirm(
                                "Share " + m + " summaries?",
                                circles.find((c) => c.id === selected)?.name +
                                  " can view " +
                                  m +
                                  " summaries" +
                                  (level === "nudge"
                                    ? " and send gentle nudges."
                                    : "."),
                              ))
                            )
                              return;
                            await checked(
                              backend!.rpc("set_share_grant", {
                                target_circle: selected,
                                target_module: m,
                                access_level: level,
                                detail_level: "summary",
                              }),
                            );
                          })
                        }
                      />
                    ))}
                  </View>
                </View>
              ))}
              {circles.find((c) => c.id === selected)?.owner_id === user ? (
                <>
                  <NativeButton
                    text="Create 7-day invite"
                    onPress={() =>
                      void run(async () => {
                        await checked(
                          backend!
                            .from("circle_invites")
                            .insert({ circle_id: selected, created_by: user }),
                        );
                      })
                    }
                  />
                  {invites
                    .filter(
                      (i) =>
                        !i.revoked_at && Date.parse(i.expires_at) > Date.now(),
                    )
                    .map((i) => (
                      <View key={i.id}>
                        <Text selectable style={native.text}>
                          Invite: {i.id}
                        </Text>
                        <NativeButton
                          text="Share invite code"
                          onPress={() =>
                            void Share.share({
                              message:
                                "Join my Routine Builder circle with code " +
                                i.id,
                            })
                          }
                        />
                        <NativeButton
                          text="Revoke invite"
                          onPress={() =>
                            void run(async () => {
                              await checked(
                                backend!
                                  .from("circle_invites")
                                  .update({
                                    revoked_at: new Date().toISOString(),
                                  })
                                  .eq("id", i.id)
                                  .eq("created_by", user),
                              );
                            })
                          }
                        />
                      </View>
                    ))}
                </>
              ) : (
                <NativeButton
                  text="Leave circle and revoke my sharing"
                  onPress={() =>
                    void run(async () => {
                      if (
                        await confirm(
                          "Leave circle?",
                          "Your outgoing grants are revoked immediately.",
                          true,
                        )
                      )
                        await checked(
                          backend!
                            .from("circle_members")
                            .delete()
                            .eq("circle_id", selected)
                            .eq("user_id", user),
                        );
                    })
                  }
                />
              )}
              <Text style={native.heading}>People & gentle nudges</Text>
              {people.map((p) => (
                <View key={p.user_id}>
                  <Text style={native.text}>
                    {p.name || "Circle member"} · {p.role}
                  </Text>
                  {p.user_id !== user && (
                    <NativeForm
                      title={"Nudge " + (p.name || "member")}
                      submit="Send one nudge"
                      fields={[
                        {
                          key: "module",
                          label: "Nudge module",
                          options: modules.filter((m) => m !== "finance"),
                        },
                      ]}
                      onSave={(v) =>
                        form(async () => {
                          await checked(
                            backend!.rpc("send_nudge", {
                              target_circle: selected,
                              recipient: p.user_id,
                              target_module: v.module,
                            }),
                          );
                        })
                      }
                    />
                  )}
                </View>
              ))}
              {!!state.workouts.length && (
                <NativeButton
                  text="Publish latest workout summary to this circle"
                  onPress={() =>
                    void run(async () => {
                      const workout = state.workouts[0];
                      if (
                        !(await confirm(
                          "Publish workout summary?",
                          "Only the title, date and exercise count appear in the circle. The full workout stays owner-private.",
                        ))
                      )
                        return;
                      const saved = await checked(
                        backend!
                          .from("module_records")
                          .upsert({
                            owner_id: user,
                            module: "gym",
                            kind: "workout",
                            payload: workout,
                            device_id: "native",
                          })
                          .select("id")
                          .single(),
                      );
                      await checked(
                        backend!.rpc("publish_workout", {
                          record: saved.data.id,
                          target_circle: selected,
                        }),
                      );
                    })
                  }
                />
              )}
              <Text style={native.heading}>Granted activity</Text>
              {feed.map((a) => (
                <View key={a.id} style={native.card}>
                  <Text style={native.text}>
                    {a.summary.title ?? a.module} · {a.summary.date}
                  </Text>
                  <Discussion key={a.id + user} activity={a.id} user={user} />
                </View>
              ))}
            </>
          )}
        </>
      )}
      {section === "Check-ins" && (
        <>
          <Text style={native.heading}>One update, chosen recipients</Text>
          <Text style={native.muted}>
            Select people for this update. Each Share replaces its audience.
            Exact coordinates are sent only for check-ins you explicitly
            captured at exact precision.
          </Text>
          {allPeople.map((p) => (
            <NativeButton
              key={p.user_id}
              text={
                (audience.includes(p.user_id) ? "✓ " : "") +
                (p.name || "Member")
              }
              onPress={() =>
                setAudience((a) =>
                  a.includes(p.user_id)
                    ? a.filter((x) => x !== p.user_id)
                    : [...a, p.user_id],
                )
              }
            />
          ))}
          {state.checkins
            .filter((c) => Date.parse(c.expiresAt) > Date.now())
            .map((c) => (
              <View key={c.id} style={native.card}>
                <Text style={native.text}>
                  {c.label} · {c.precision} · expires{" "}
                  {new Date(c.expiresAt).toLocaleString()}
                </Text>
                <NativeButton
                  text="Share only with selected people"
                  onPress={() =>
                    void run(async () => {
                      if (!audience.length)
                        throw Error(
                          "Choose at least one recipient, or use Revoke.",
                        );
                      if (
                        !(await confirm(
                          "Share this " + c.precision + " check-in?",
                          audience.length +
                            " selected people can view this update until its expiry.",
                        ))
                      )
                        return;
                      await checked(
                        backend!.from("checkins").upsert({
                          id: c.id,
                          owner_id: user,
                          precision: c.precision,
                          place_label: c.label,
                          note: c.note,
                          lat: c.precision === "label" ? null : c.lat,
                          lng: c.precision === "label" ? null : c.lng,
                          expires_at: c.expiresAt,
                        }),
                      );
                      await checked(
                        backend!.rpc("share_checkin", {
                          target: c.id,
                          recipients: audience,
                        }),
                      );
                    })
                  }
                />
                <NativeButton
                  text="Revoke this update's audience"
                  onPress={() =>
                    void run(async () => {
                      await checked(
                        backend!.rpc("share_checkin", {
                          target: c.id,
                          recipients: [],
                        }),
                      );
                    })
                  }
                />
              </View>
            ))}
          <Text style={native.heading}>Updates shared with you</Text>
          {received
            .filter((c) => Date.parse(c.expires_at) > Date.now())
            .map((c) => (
              <Text key={c.id} style={native.text}>
                {c.place_label} · {c.note} · {c.precision} · expires{" "}
                {new Date(c.expires_at).toLocaleString()}
              </Text>
            ))}
        </>
      )}
      {section === "Challenges" && (
        <>
          <Text style={native.muted}>
            Joining explicitly shares only your progress. Finance goals use
            percentages; transaction amounts stay private.
          </Text>
          {!!circles.length && (
            <NativeForm
              key={circles.map((c) => c.id).join(",")}
              title="Create a shared goal"
              fields={[
                {
                  key: "circle",
                  label: "Challenge circle",
                  options: circles.map(
                    (c) => c.name + " · " + c.id.slice(0, 6),
                  ),
                },
                { key: "title", label: "Challenge title" },
                { key: "module", label: "Challenge module", options: modules },
                {
                  key: "target",
                  label: "Target (Finance always 100%)",
                  type: "number",
                  value: "5",
                },
                { key: "start", label: "Starts", type: "date", value: today },
                {
                  key: "end",
                  label: "Ends",
                  type: "date",
                  value: shiftDate(today, 7),
                },
              ]}
              onSave={(v) =>
                form(async () => {
                  if (v.end < v.start || Number(v.target) <= 0)
                    throw Error("Check the dates and positive target.");
                  await checked(
                    backend!.from("challenges").insert({
                      circle_id: circles.find(
                        (c) => c.name + " · " + c.id.slice(0, 6) === v.circle,
                      )!.id,
                      creator_id: user,
                      title: v.title,
                      module: v.module,
                      target: v.module === "finance" ? 100 : Number(v.target),
                      starts_on: v.start,
                      ends_on: v.end,
                    }),
                  );
                })
              }
            />
          )}
          {challenges.map((c) => {
            const joined = members.find(
              (m) => m.challenge_id === c.id && m.user_id === user,
            );
            return (
              <View key={c.id} style={native.card}>
                <Text style={native.heading}>{c.title}</Text>
                <Text style={native.muted}>
                  {c.module} · {c.starts_on} → {c.ends_on} · target {c.target}
                </Text>
                {joined ? (
                  <>
                    <NativeForm
                      title={"Progress for " + c.title}
                      submit="Share progress"
                      fields={[
                        {
                          key: "progress",
                          label: "Your progress",
                          type: "number",
                          value: String(joined.progress),
                        },
                      ]}
                      onSave={(v) =>
                        form(async () => {
                          if (Number(v.progress) > c.target)
                            throw Error("Progress cannot exceed the target.");
                          await checked(
                            backend!.rpc("update_challenge", {
                              target: c.id,
                              progress_value: Number(v.progress),
                            }),
                          );
                        })
                      }
                    />
                    <NativeButton
                      text="Leave and remove my progress"
                      onPress={() =>
                        void run(async () => {
                          await checked(
                            backend!
                              .from("challenge_members")
                              .delete()
                              .eq("challenge_id", c.id)
                              .eq("user_id", user),
                          );
                        })
                      }
                    />
                  </>
                ) : (
                  <NativeButton
                    text="Join & share my progress"
                    onPress={() =>
                      void run(async () => {
                        if (
                          await confirm(
                            "Join challenge?",
                            "Your progress becomes visible to this circle.",
                          )
                        )
                          await checked(
                            backend!.from("challenge_members").insert({
                              challenge_id: c.id,
                              user_id: user,
                              progress: 0,
                            }),
                          );
                      })
                    }
                  />
                )}
                {members
                  .filter((m) => m.challenge_id === c.id)
                  .sort((a, b) => b.progress - a.progress)
                  .map((m, i) => (
                    <Text key={m.user_id} style={native.text}>
                      {i + 1}.{" "}
                      {m.user_id === user ? "You" : "Circle participant"} ·{" "}
                      {m.progress} / {c.target}
                    </Text>
                  ))}
              </View>
            );
          })}
        </>
      )}
      {section === "Public moments" && (
        <>
          <Text style={native.muted}>
            A public username exposes your display name. Only individually
            published event copies are public; logs, locations and circles stay
            private.
          </Text>
          <NativeForm
            title="Choose a public username"
            submit="Create public profile"
            fields={[{ key: "slug", label: "Public username", value: slug }]}
            onSave={(v) =>
              form(async () => {
                await checked(
                  backend!.rpc("set_username", { slug: v.slug.trim() }),
                );
              })
            }
          />
          {!!slug && (
            <NativeButton
              text={"Open /" + slug}
              onPress={() => {
                const base = process.env.EXPO_PUBLIC_APP_URL;
                if (!base)
                  setError(
                    "Set EXPO_PUBLIC_APP_URL for deployed profile links.",
                  );
                else
                  void Linking.openURL(
                    new URL("/" + slug, base).toString(),
                  ).catch((e) => setError(e.message));
              }}
            />
          )}
          {state.events.map((e) => (
            <View key={e.id}>
              <Text style={native.text}>{e.title}</Text>
              <NativeButton
                text={
                  published.some((p) => p.event_id === e.id)
                    ? "Update this public copy"
                    : "Publish this event"
                }
                onPress={() =>
                  void run(async () => {
                    if (
                      !(await confirm(
                        "Publish " + e.title + "?",
                        "Anyone can see its title, date, timezone, category and your display name.",
                      ))
                    )
                      return;
                    await checked(
                      backend!.rpc("publish_countdown", {
                        event_key: e.id,
                        event_title: e.title,
                        event_at: e.at,
                        event_timezone: e.timezone,
                        event_recurrence: e.recurrence,
                        event_category: e.category,
                      }),
                    );
                  })
                }
              />
            </View>
          ))}
          {published.map((p) => (
            <NativeButton
              key={p.id}
              text={"Unpublish " + p.title}
              onPress={() =>
                void run(async () => {
                  await checked(
                    backend!
                      .from("public_countdowns")
                      .delete()
                      .eq("id", p.id)
                      .eq("owner_id", user),
                  );
                })
              }
            />
          ))}
          <NativeButton
            text="Remove my public profile and all countdown copies"
            onPress={() =>
              void run(async () => {
                if (
                  await confirm(
                    "Remove public profile?",
                    "Your private events remain intact.",
                    true,
                  )
                )
                  await checked(backend!.rpc("unpublish_profile"));
              })
            }
          />
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={native.error}>
          {error}
        </Text>
      )}
    </View>
  );
}
function Discussion({ activity, user }: { activity: string; user: string }) {
  const [comments, setComments] = useState<
      { id: string; user_id: string; body: string }[]
    >([]),
    [reactions, setReactions] = useState<{ user_id: string; emoji: string }[]>(
      [],
    ),
    [error, setError] = useState("");
  async function load() {
    const [c, r] = await Promise.all([
      checked(
        backend!
          .from("comments")
          .select("id,user_id,body")
          .eq("activity_id", activity)
          .order("created_at"),
      ),
      checked(
        backend!
          .from("reactions")
          .select("user_id,emoji")
          .eq("activity_id", activity),
      ),
    ]);
    setComments(c.data);
    setReactions(r.data);
  }
  async function run(fn: () => Promise<unknown>) {
    try {
      const {
        data: { user: current },
      } = await backend!.auth.getUser();
      if (current?.id !== user) throw Error("Account changed.");
      await fn();
      await load();
      setError("");
      return true;
    } catch (e) {
      setError((e as Error).message);
      setComments([]);
      setReactions([]);
      return false;
    }
  }
  async function form(fn: () => Promise<unknown>) {
    if (!(await run(fn)))
      throw Error(
        "Cloud action did not complete. Check the connection message.",
      );
  }
  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, [activity, user]);
  return (
    <View>
      <View style={native.wrap}>
        {["💪", "👏", "❤️"].map((emoji) => (
          <NativeButton
            key={emoji}
            text={
              emoji + " " + reactions.filter((r) => r.emoji === emoji).length
            }
            onPress={() =>
              void run(async () => {
                if (
                  reactions.some((r) => r.user_id === user && r.emoji === emoji)
                )
                  await checked(
                    backend!
                      .from("reactions")
                      .delete()
                      .eq("activity_id", activity)
                      .eq("user_id", user),
                  );
                else
                  await checked(
                    backend!
                      .from("reactions")
                      .upsert({ activity_id: activity, user_id: user, emoji }),
                  );
              })
            }
          />
        ))}
      </View>
      {comments.map((c) => (
        <View key={c.id}>
          <Text style={native.text}>{c.body}</Text>
          {c.user_id === user && (
            <NativeButton
              text="Delete my comment"
              onPress={() =>
                void run(async () => {
                  await checked(
                    backend!
                      .from("comments")
                      .delete()
                      .eq("id", c.id)
                      .eq("user_id", user),
                  );
                })
              }
            />
          )}
        </View>
      ))}
      <NativeForm
        title="A little encouragement"
        submit="Post comment"
        fields={[{ key: "body", label: "Comment" }]}
        onSave={(v) =>
          form(async () => {
            if (v.body.length > 1000)
              throw Error("Keep comments under 1000 characters.");
            await checked(
              backend!.from("comments").insert({
                activity_id: activity,
                user_id: user,
                body: v.body.trim(),
              }),
            );
          })
        }
      />
      {!!error && <Text style={native.error}>{error}</Text>}
    </View>
  );
}

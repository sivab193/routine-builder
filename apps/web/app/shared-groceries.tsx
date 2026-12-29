"use client";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { State } from "@routine/core";
import { EntryForm, Choice, Input, value } from "./components";
type Item = {
  id: string;
  list_id: string;
  name: string;
  quantity: string;
  category: string;
  checked: boolean;
  checked_by: string | null;
  revision: number;
  deleted: boolean;
};
type Operation = {
  id: string;
  list: string;
  item: string;
  action: "add" | "check" | "delete";
  revision: number;
  data: Record<string, unknown>;
};
type Conflict = { operation: Operation; item: Item | null };
export default function SharedGroceries({
  backend,
  state,
}: {
  backend: SupabaseClient | null;
  state: State;
}) {
  const [owner, setOwner] = useState(""),
    [lists, setLists] = useState<
      { id: string; name: string; owner_id: string }[]
    >([]),
    [items, setItems] = useState<Item[]>([]),
    [circles, setCircles] = useState<{ id: string; name: string }[]>([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState(""),
    [outbox, setOutbox] = useState<Operation[]>([]),
    [conflicts, setConflicts] = useState<Conflict[]>([]),
    [busy, setBusy] = useState(false);
  const ownerRef = useRef(owner),
    ops = useRef(outbox),
    working = useRef(false);
  const conflictRef = useRef(conflicts);
  conflictRef.current = conflicts;
  ownerRef.current = owner;
  ops.current = outbox;
  function persist(next: Operation[]) {
    if (!ownerRef.current) return;
    localStorage.setItem(
      "routine-grocery-outbox:" + ownerRef.current,
      JSON.stringify(next),
    );
    ops.current = next;
    setOutbox(next);
  }
  function persistConflicts(next: Conflict[]) {
    localStorage.setItem(
      "routine-grocery-conflicts:" + ownerRef.current,
      JSON.stringify(next),
    );
    conflictRef.current = next;
    setConflicts(next);
  }
  async function refresh() {
    if (!backend || !ownerRef.current) return;
    const [listResult, itemResult, circleResult] = await Promise.all([
      backend.from("shared_lists").select("*"),
      backend.from("shared_items").select("*"),
      backend.from("circles").select("id,name"),
    ]);
    for (const r of [listResult, itemResult, circleResult])
      if (r.error) throw r.error;
    setLists(listResult.data ?? []);
    setItems(itemResult.data ?? []);
    setCircles(circleResult.data ?? []);
    localStorage.setItem(
      "routine-grocery-cache:" + ownerRef.current,
      JSON.stringify({
        lists: listResult.data ?? [],
        items: itemResult.data ?? [],
        circles: circleResult.data ?? [],
      }),
    );
    setSelected((s) =>
      listResult.data?.some((l) => l.id === s)
        ? s
        : (listResult.data?.[0]?.id ?? ""),
    );
  }
  useEffect(() => {
    if (!backend) return;
    let active = true;
    const bind = async () => {
      const {
        data: { session },
      } = await backend.auth.getSession();
      if (!active) return;
      const id = session?.user.id ?? "";
      ownerRef.current = id;
      setOwner(id);
      setLists([]);
      setItems([]);
      if (id) {
        const raw = localStorage.getItem("routine-grocery-cache:" + id);
        if (raw) {
          const cache = JSON.parse(raw);
          setLists(cache.lists);
          setItems(cache.items);
          setCircles(cache.circles);
          setSelected(cache.lists[0]?.id ?? "");
        }
      }
      const restoredConflicts = id
        ? JSON.parse(
            localStorage.getItem("routine-grocery-conflicts:" + id) ?? "[]",
          )
        : [];
      conflictRef.current = restoredConflicts;
      setConflicts(restoredConflicts);
      setOutbox(
        id
          ? JSON.parse(
              localStorage.getItem("routine-grocery-outbox:" + id) ?? "[]",
            )
          : [],
      );
      if (id) void refresh().catch((e) => setError(e.message));
    };
    void bind();
    const { data } = backend.auth.onAuthStateChange(() => {
      void bind();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [backend]);
  async function flush() {
    if (!backend || !ownerRef.current || working.current || !navigator.onLine)
      return;
    working.current = true;
    setBusy(true);
    try {
      const {
        data: { user },
      } = await backend.auth.getUser();
      if (user?.id !== ownerRef.current)
        throw Error("Account changed. Reconnect before syncing.");
      while (ops.current.length) {
        const op = ops.current[0],
          result = await backend.rpc("mutate_grocery", {
            claimed_actor: ownerRef.current,
            target_list: op.list,
            item_id: op.item,
            operation_id: op.id,
            action: op.action,
            expected_revision: op.revision,
            data: op.data,
          });
        if (result.error) throw result.error;
        if (result.data.status === "conflict")
          persistConflicts([
            ...conflictRef.current,
            { operation: op, item: result.data.item },
          ]);
        persist(
          ops.current
            .filter((x) => x.id !== op.id)
            .map((x) =>
              x.item === op.item && result.data.status === "ok"
                ? { ...x, revision: result.data.item.revision }
                : x,
            ),
        );
      }
      await refresh();
      setError("");
    } catch (e) {
      setError(
        (e as { message?: string }).message ??
          "Shared lists are offline. Changes remain queued.",
      );
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    const interval = setInterval(() => {
      void flush();
    }, 10000);
    const online = () => {
      void flush();
    };
    window.addEventListener("online", online);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", online);
    };
  }, [backend]);
  useEffect(() => {
    if (!backend || !owner) return;
    const channel = backend
      .channel("shared-groceries-" + owner)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shared_items" },
        () => {
          void refresh().catch((e) => setError(e.message));
        },
      )
      .subscribe();
    return () => {
      void backend.removeChannel(channel);
    };
  }, [backend, owner]);
  function queue(op: Operation) {
    const existing = ops.current.find((x) => x.item === op.item);
    persist([
      ...ops.current.filter((x) => x.item !== op.item),
      { ...op, revision: existing?.revision ?? op.revision },
    ]);
    void flush();
  }
  if (!backend) return null;
  return (
    <section className="module-extension card padded">
      <div className="section-title">
        <h2>Shared household lists</h2>
        <button
          className="text-button"
          disabled={busy}
          onClick={() => void flush()}
        >
          Sync {outbox.length} queued changes
        </button>
      </div>
      <p>
        Share one list explicitly. A collaborator can edit its items; your other
        lists and modules stay private.
      </p>
      {!owner ? (
        <p className="field-note">Sign in to connect a household list.</p>
      ) : (
        <>
          {!!state.lists.length && !!circles.length && (
            <EntryForm
              title="Share a local list with a circle"
              button="Share this list for editing"
              onSave={(f) => {
                const list = state.lists.find(
                    (l) => l.name === value(f, "list"),
                  )!,
                  circle = circles.find((c) => c.name === value(f, "circle"))!;
                if (
                  !confirm(
                    `${circle.name} will see every item in ${list.name} and may add, check or remove its items. Share only this list?`,
                  )
                )
                  return;
                void backend
                  .rpc("share_grocery_list", {
                    target_circle: circle.id,
                    list_name: list.name,
                    items: list.items,
                  })
                  .then(async (r) => {
                    if (r.error) {
                      setError(r.error.message);
                      return;
                    }
                    setSelected(r.data);
                    await refresh();
                  });
              }}
            >
              <Choice
                label="Local list to share"
                name="list"
                values={state.lists.map((l) => l.name)}
              />
              <Choice
                label="Circle for this list"
                name="circle"
                values={circles.map((c) => c.name)}
              />
            </EntryForm>
          )}
          <div className="tabs">
            {lists.map((l) => (
              <button
                key={l.id}
                onClick={() => setSelected(l.id)}
                className={selected === l.id ? "selected" : ""}
              >
                {l.name}
              </button>
            ))}
          </div>
          {items
            .filter((i) => i.list_id === selected && !i.deleted)
            .map((item) => {
              const pending = outbox.find((o) => o.item === item.id),
                checked =
                  pending?.action === "check"
                    ? Boolean(pending.data.checked)
                    : item.checked;
              return (
                <div className="list-row" key={item.id}>
                  <button
                    className={"checkbox " + (checked ? "checked" : "")}
                    aria-label={`Shared check ${item.name}`}
                    onClick={() =>
                      queue({
                        id: crypto.randomUUID(),
                        list: selected,
                        item: item.id,
                        action: "check",
                        revision: item.revision,
                        data: { checked: !checked },
                      })
                    }
                  >
                    {checked ? "✓" : ""}
                  </button>
                  <div className="grow">
                    <strong>{item.name}</strong>
                    <p>
                      {item.quantity} · {item.category}
                      {item.checked_by
                        ? " · checked by " +
                          (item.checked_by === owner
                            ? "you"
                            : "a circle member")
                        : ""}
                      {pending ? " · queued" : ""}
                    </p>
                  </div>
                  <button
                    className="text-button"
                    onClick={() =>
                      queue({
                        id: crypto.randomUUID(),
                        list: selected,
                        item: item.id,
                        action: "delete",
                        revision: item.revision,
                        data: {},
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          {selected && (
            <EntryForm
              title="Add a shared item"
              button="Add shared item"
              onSave={(f) => {
                queue({
                  id: crypto.randomUUID(),
                  list: selected,
                  item: crypto.randomUUID(),
                  action: "add",
                  revision: 0,
                  data: {
                    name: value(f, "name"),
                    quantity: value(f, "quantity"),
                    category: "Other",
                  },
                });
              }}
            >
              <Input label="Shared item name" name="name" />
              <Input label="Shared item quantity" name="quantity" value="1" />
            </EntryForm>
          )}
          {conflicts.map((c) => (
            <div
              key={c.operation.id}
              className="notice"
              style={{ display: "block" }}
            >
              <p>
                Another person changed {c.item?.name ?? "this item"}. Your
                attempted change is retained.
              </p>
              <pre>{JSON.stringify(c.operation.data)}</pre>
              <p>
                Current:{" "}
                {c.item?.deleted
                  ? "removed"
                  : c.item?.checked
                    ? "checked"
                    : "unchecked"}{" "}
                · revision {c.item?.revision ?? 0}
              </p>
              <div className="button-row">
                <button
                  className="button secondary"
                  onClick={() =>
                    persistConflicts(conflictRef.current.filter((x) => x !== c))
                  }
                >
                  Use current version
                </button>
                {c.item && !c.item.deleted && (
                  <button
                    className="button secondary"
                    onClick={() => {
                      persistConflicts(
                        conflictRef.current.filter((x) => x !== c),
                      );
                      queue({
                        ...c.operation,
                        id: crypto.randomUUID(),
                        revision: c.item!.revision,
                      });
                    }}
                  >
                    Apply my change to current version
                  </button>
                )}
              </div>
            </div>
          ))}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {lists.find((l) => l.id === selected)?.owner_id === owner && (
            <button
              className="text-button"
              onClick={async () => {
                if (
                  !confirm("Revoke every circle’s access to this shared list?")
                )
                  return;
                const result = await backend
                  .from("share_grants")
                  .update({ revoked_at: new Date().toISOString() })
                  .eq("owner_id", owner)
                  .eq("scope_id", selected);
                if (result.error) setError(result.error.message);
                else setError("List sharing revoked.");
              }}
            >
              Revoke this list’s sharing
            </button>
          )}
        </>
      )}
    </section>
  );
}

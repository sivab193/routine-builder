import { useEffect, useRef, useState } from "react";
import { View, Text, Alert, AppState } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  GrocerySync,
  type GroceryState,
  type GroceryOperation,
} from "@routine/api-client";
import { uid, type State } from "@routine/core";
import { backend } from "./cloud";
import { NativeForm, NativeButton, native } from "./forms";
const empty: GroceryState = { outbox: [], conflicts: [], lists: [], items: [] };
export default function SharedGroceries({
  state,
  visible,
}: {
  state: State;
  visible: boolean;
}) {
  const [owner, setOwner] = useState(""),
    [data, setData] = useState(empty),
    [circles, setCircles] = useState<{ id: string; name: string }[]>([]),
    [selected, setSelected] = useState(""),
    [error, setError] = useState("");
  const engine = useRef<GrocerySync | null>(null),
    account = useRef(""),
    alive = useRef(true);
  async function run(fn: () => Promise<unknown>) {
    try {
      await fn();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (!backend) return;
    alive.current = true;
    async function bind() {
      const {
          data: { session },
        } = await backend!.auth.getSession(),
        id = session?.user.id ?? "";
      if (!alive.current || (account.current === id && engine.current)) return;
      account.current = id;
      setOwner(id);
      setData(empty);
      setCircles([]);
      setSelected("");
      engine.current = null;
      if (!id) return;
      const check = async () => {
        const {
          data: { user },
        } = await backend!.auth.getUser();
        if (user?.id !== id)
          throw Error("Account changed. Reconnect before syncing.");
      };
      const sync = new GrocerySync(
        id,
        AsyncStorage,
        {
          async pull() {
            await check();
            const lists = await backend!.from("shared_lists").select("*");
            if (lists.error) throw lists.error;
            const items = [];
            for (let offset = 0; ; offset += 500) {
              const rows = await backend!
                .from("shared_items")
                .select("*")
                .order("id")
                .range(offset, offset + 499);
              if (rows.error) throw rows.error;
              items.push(...rows.data);
              if (rows.data.length < 500) break;
            }
            return { lists: lists.data, items };
          },
          async apply(op) {
            await check();
            const r = await backend!.rpc("mutate_grocery", {
              claimed_actor: id,
              target_list: op.list,
              item_id: op.item,
              operation_id: op.id,
              action: op.action,
              expected_revision: op.revision,
              data: op.data,
            });
            if (r.error) throw r.error;
            return r.data;
          },
        },
        (v) => {
          if (alive.current && account.current === id) setData(v);
        },
      );
      engine.current = sync;
      try {
        await sync.load();
        await sync.flush();
        const c = await backend!.from("circles").select("id,name");
        if (c.error) throw c.error;
        if (alive.current && account.current === id) setCircles(c.data);
      } catch (e) {
        if (alive.current && account.current === id)
          setError((e as Error).message);
      }
    }
    void bind();
    const { data } = backend.auth.onAuthStateChange(() => {
      void bind();
    });
    const flush = () => {
      if (AppState.currentState === "active")
        void engine.current?.flush().catch((e) => setError(e.message));
    };
    const timer = setInterval(flush, 15000),
      sub = AppState.addEventListener("change", (s) => {
        if (s === "active") flush();
      });
    const channel = backend
      .channel("native-shared-groceries")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shared_items" },
        flush,
      )
      .subscribe();
    return () => {
      alive.current = false;
      account.current = "";
      engine.current = null;
      data.subscription.unsubscribe();
      clearInterval(timer);
      sub.remove();
      void backend!.removeChannel(channel);
    };
  }, []);
  useEffect(() => {
    if (!data.lists.some((l) => l.id === selected))
      setSelected(data.lists[0]?.id ?? "");
  }, [data.lists, selected]);
  async function queue(op: GroceryOperation) {
    await engine.current!.queue(op);
    await engine.current!.flush();
  }
  if (!visible) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Shared household groceries</Text>
      <Text style={native.muted}>
        Share one list, with item-level edits and a durable offline queue. Other
        local lists remain private.
      </Text>
      {!backend || !owner ? (
        <Text style={native.muted}>
          Configure Supabase and sign in to connect.
        </Text>
      ) : (
        <>
          <NativeButton
            text={`Sync · ${data.outbox.length} queued`}
            onPress={() =>
              void run(async () => {
                await engine.current!.flush();
                const r = await backend!.from("circles").select("id,name");
                if (r.error) throw r.error;
                setCircles(r.data);
              })
            }
          />
          {!!state.lists.length && !!circles.length && (
            <NativeForm
              key={circles.map((c) => c.id).join(",")}
              title="Share a selected local list"
              submit="Share list"
              fields={[
                {
                  key: "list",
                  label: "Local list",
                  options: state.lists.map(
                    (l) => l.name + " · " + l.id.slice(0, 6),
                  ),
                },
                {
                  key: "circle",
                  label: "Circle",
                  options: circles.map(
                    (c) => c.name + " · " + c.id.slice(0, 6),
                  ),
                },
              ]}
              onSave={(v) =>
                new Promise<void>((resolve, reject) => {
                  const list = state.lists.find(
                      (l) => l.name + " · " + l.id.slice(0, 6) === v.list,
                    )!,
                    circle = circles.find(
                      (c) => c.name + " · " + c.id.slice(0, 6) === v.circle,
                    )!;
                  Alert.alert(
                    "Share only this list?",
                    circle.name +
                      " can see, add, check and remove every item in " +
                      list.name +
                      ".",
                    [
                      {
                        text: "Cancel",
                        style: "cancel",
                        onPress: () => resolve(),
                      },
                      {
                        text: "Share",
                        onPress: () => {
                          void (async () => {
                            const r = await backend!.rpc("share_grocery_list", {
                              target_circle: circle.id,
                              list_name: list.name,
                              items: list.items,
                            });
                            if (r.error) throw r.error;
                            await engine.current!.flush();
                            setSelected(r.data);
                            resolve();
                          })().catch(reject);
                        },
                      },
                    ],
                  );
                })
              }
            />
          )}
          <View style={native.wrap}>
            {data.lists.map((l) => (
              <NativeButton
                key={l.id}
                text={(selected === l.id ? "✓ " : "") + l.name}
                onPress={() => setSelected(l.id)}
              />
            ))}
          </View>
          {data.items
            .filter((i) => i.list_id === selected && !i.deleted)
            .map((i) => {
              const pending = data.outbox.filter((o) => o.item === i.id).at(-1);
              if (pending?.action === "delete") return null;
              const checked =
                pending?.action === "check"
                  ? Boolean(pending.data.checked)
                  : i.checked;
              return (
                <View key={i.id}>
                  <Text style={native.text}>
                    {checked ? "✓" : "○"} {i.name} · {i.quantity}{" "}
                    {pending ? " · queued" : ""}
                  </Text>
                  <NativeButton
                    text={checked ? "Uncheck item" : "Check item"}
                    onPress={() =>
                      void run(() =>
                        queue({
                          id: uid(),
                          item: i.id,
                          list: i.list_id,
                          action: "check",
                          revision: i.revision,
                          data: { checked: !checked },
                        }),
                      )
                    }
                  />
                  <NativeButton
                    text="Remove shared item"
                    onPress={() =>
                      void run(() =>
                        queue({
                          id: uid(),
                          item: i.id,
                          list: i.list_id,
                          action: "delete",
                          revision: i.revision,
                          data: {},
                        }),
                      )
                    }
                  />
                </View>
              );
            })}
          {!!selected && (
            <NativeForm
              key={selected}
              title="Add a shared item"
              fields={[
                { key: "name", label: "Shared item name" },
                { key: "quantity", label: "Quantity", value: "1" },
                { key: "category", label: "Category", value: "Pantry" },
              ]}
              onSave={(v) =>
                queue({
                  id: uid(),
                  item: uid(),
                  list: selected,
                  action: "add",
                  revision: 0,
                  data: {
                    name: v.name,
                    quantity: v.quantity,
                    category: v.category,
                  },
                })
              }
            />
          )}
          {!!data.items.filter(i=>i.list_id===selected&&!i.deleted).length&&<NativeForm key={'edit-'+selected} title="Edit a shared item" fields={[{key:'item',label:'Shared item to edit',options:data.items.filter(i=>i.list_id===selected&&!i.deleted).map(i=>i.name+' · '+i.id.slice(0,6))},{key:'name',label:'Updated name'},{key:'quantity',label:'Updated quantity',value:'1'},{key:'category',label:'Updated category',value:'Pantry'}]} onSave={v=>{const item=data.items.find(i=>i.list_id===selected&&i.name+' · '+i.id.slice(0,6)===v.item);if(!item)throw Error('Refresh and select the current item.');return queue({id:uid(),item:item.id,list:item.list_id,action:'edit',revision:item.revision,data:{name:v.name,quantity:v.quantity,category:v.category}})}}/>}
          {data.conflicts.map((c) => (
            <View key={c.operation.id} style={native.card}>
              <Text style={native.heading}>Choose a version</Text>
              <Text style={native.text}>
                Your change: {JSON.stringify(c.operation.data)}
              </Text>
              <Text style={native.muted}>
                Current: {c.item?.deleted ? "Removed" : JSON.stringify(c.item)}.
                Revision {c.item?.revision ?? 0}
              </Text>
              <NativeButton
                text="Use current version"
                onPress={() =>
                  void run(() =>
                    engine.current!.resolve(c.operation.id, "remote", uid()),
                  )
                }
              />
              {c.item && !c.item.deleted && (
                <NativeButton
                  text="Apply my change to current version"
                  onPress={() =>
                    void run(async () => {
                      await engine.current!.resolve(
                        c.operation.id,
                        "local",
                        uid(),
                      );
                      await engine.current!.flush();
                    })
                  }
                />
              )}
            </View>
          ))}
          {data.outbox.map((o) => (
            <View key={o.id}>
              <Text style={native.muted}>
                Queued {o.action}: {String(o.data.name ?? o.item)}
              </Text>
              <NativeButton
                text="Discard queued attempt"
                onPress={() =>
                  Alert.alert(
                    "Discard queued attempt?",
                    "An earlier send may already have reached the server. Refresh to see its current value.",
                    [
                      { text: "Cancel", style: "cancel" },
                      {
                        text: "Discard",
                        onPress: () =>
                          void run(() => engine.current!.discard(o.id)),
                      },
                    ],
                  )
                }
              />
            </View>
          ))}
          {data.lists.find((l) => l.id === selected)?.owner_id === owner && (
            <NativeButton
              text="Revoke this list's sharing"
              onPress={() =>
                Alert.alert(
                  "Revoke shared access?",
                  "Every circle loses access to this shared list.",
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Revoke",
                      style: "destructive",
                      onPress: () =>
                        void run(async () => {
                          const r = await backend!
                            .from("share_grants")
                            .update({ revoked_at: new Date().toISOString() })
                            .eq("owner_id", owner)
                            .eq("scope_id", selected);
                          if (r.error) throw r.error;
                          await engine.current!.flush();
                        }),
                    },
                  ],
                )
              }
            />
          )}
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={native.error}>
          {error}. Local queued changes are preserved.
        </Text>
      )}
    </View>
  );
}

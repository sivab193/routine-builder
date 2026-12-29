import { useState, useEffect, useRef } from "react";
import { AppState, View, Text, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import {
  RecordSync,
  recordTransport,
  registerDeviceSync,
} from "@routine/api-client";
import { type State, type SyncMetadata } from "@routine/core";
import { backend } from "./cloud";
import { NativeButton, native } from "./forms";
export default function NativeRecordSync({
  state,
  onRestore,
  visible,
}: {
  state: State;
  onRestore: (s: State) => void;
  visible: boolean;
}) {
  const engine = useRef<RecordSync | null>(null),
    bindingReady = useRef(false),
    boundOwner = useRef(""),
    latest = useRef(state),
    restore = useRef(onRestore);
  latest.current = state;
  restore.current = onRestore;
  useEffect(
    () =>
      registerDeviceSync(async () => {
        await engine.current?.pause();
      }),
    [],
  );
  const [meta, setMeta] = useState<SyncMetadata | null>(null),
    [error, setError] = useState(""),
    [signed, setSigned] = useState(false);
  useEffect(() => {
    if (!backend) return;
    let active = true;
    async function bind() {
      const {
        data: { session },
      } = await backend!.auth.getSession();
      if (!active) return;
      if (session?.user.id === boundOwner.current && engine.current) return;
      boundOwner.current = session?.user.id ?? "";
      bindingReady.current = false;
      setSigned(!!session);
      engine.current = null;
      setMeta(null);
      if (!session) return;
      const sync = new RecordSync(
        session.user.id,
        AsyncStorage,
        recordTransport(backend!, session.user.id),
        () => Crypto.randomUUID(),
        (s) => {
          if (active && boundOwner.current === session.user.id)
            restore.current(s);
        },
        (m) => active && boundOwner.current === session.user.id && setMeta(m),
      );
      engine.current = sync;
      try {
        const workspaceOwner = await AsyncStorage.getItem(
          "routine-sync-workspace-owner",
        );
        if (await sync.load()) {
          if (workspaceOwner !== session.user.id) {
            await sync.pause();
            setError(
              "Account changed. Explicitly choose the device or cloud workspace to connect.",
            );
            return;
          }
          bindingReady.current = true;
          await sync.observe(latest.current);
          await sync.flush();
        }
      } catch (e) {
        setError((e as Error).message);
      }
    }
    void bind();
    const { data } = backend.auth.onAuthStateChange(() => {
      void bind();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    if (meta?.enabled && bindingReady.current)
      void engine.current?.observe(state).catch((e) => setError(e.message));
  }, [state, meta?.enabled]);
  useEffect(() => {
    const flush = () => {
      if (AppState.currentState === "active" && bindingReady.current)
        void engine.current
          ?.flush()
          .then(() => setError(""))
          .catch((e) => setError(e.message));
    };
    const timer = setInterval(flush, 15000),
      sub = AppState.addEventListener(
        "change",
        (s) => s === "active" && flush(),
      );
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    try {
      await fn();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function connect(useRemote: boolean) {
    bindingReady.current = true;
    await engine.current!.connect(latest.current, useRemote);
    await AsyncStorage.setItem(
      "routine-sync-workspace-owner",
      boundOwner.current,
    );
  }
  if (!visible) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Private record sync</Text>
      <Text style={native.muted}>
        Durable offline queue, per-item merge, and explicit conflict choices.
        Your whole workspace is never shared with a circle.
      </Text>
      {!backend || !signed ? (
        <Text style={native.muted}>
          Configure Supabase and sign in to connect.
        </Text>
      ) : !meta?.enabled ? (
        <>
          <NativeButton
            text="Enable sync from this device"
            onPress={() =>
              Alert.alert(
                "Enable private sync?",
                "This uploads your personal records to your account.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Enable",
                    onPress: () => void run(() => connect(false)),
                  },
                ],
              )
            }
          />
          <NativeButton
            text="Load cloud records & connect"
            onPress={() =>
              Alert.alert(
                "Load cloud workspace?",
                "Export this device first. This replaces its current workspace.",
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Load",
                    onPress: () => void run(() => connect(true)),
                  },
                ],
              )
            }
          />
        </>
      ) : (
        <>
          <NativeButton
            text={`Sync now · ${meta.outbox.length} queued`}
            onPress={() => void run(() => engine.current!.flush())}
          />
          <NativeButton
            text="Pause record sync"
            onPress={() => void run(() => engine.current!.pause())}
          />
        </>
      )}
      {meta?.conflicts.map((c) => (
        <View style={native.card} key={c.operation.key}>
          <Text style={native.text}>{c.operation.key}</Text>
          <Text style={native.muted}>
            Device: {JSON.stringify(c.operation.value)}
          </Text>
          <Text style={native.muted}>
            Cloud: {JSON.stringify(c.remote.value)}
          </Text>
          <NativeButton
            text="Keep device version"
            onPress={() =>
              void run(() => engine.current!.resolve(c.operation.key, "local"))
            }
          />
          <NativeButton
            text="Use cloud version"
            onPress={() =>
              void run(() => engine.current!.resolve(c.operation.key, "remote"))
            }
          />
        </View>
      ))}
      {!!error && <Text style={native.error}>{error}</Text>}
      {meta?.log.slice(0, 10).map((l, i) => (
        <Text style={native.muted} key={i}>
          {l.message}
        </Text>
      ))}
    </View>
  );
}

"use client";
import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  RecordSync,
  recordTransport,
  registerDeviceSync,
} from "@routine/api-client";
import type { State, SyncMetadata } from "@routine/core";
export default function RecordSyncPanel({
  backend,
  state,
  onRestore,
}: {
  backend: SupabaseClient | null;
  state: State;
  onRestore: (s: State) => void;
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
    [busy, setBusy] = useState(false),
    [account, setAccount] = useState("");
  useEffect(() => {
    if (!backend) return;
    let cancelled = false,
      release: (() => void) | undefined,
      unsubscribe: (() => void) | undefined;
    async function bind() {
      const {
        data: { user },
      } = await backend!.auth.getUser();
      if (cancelled) return;
      if (user?.id === boundOwner.current && engine.current) return;
      boundOwner.current = user?.id ?? "";
      bindingReady.current = false;
      engine.current = null;
      setMeta(null);
      setAccount(user?.id ?? "");
      if (!user) return;
      const sync = new RecordSync(
        user.id,
        {
          async getItem(k) {
            return localStorage.getItem(k);
          },
          async setItem(k, v) {
            localStorage.setItem(k, v);
          },
        },
        recordTransport(backend!, user.id),
        () => crypto.randomUUID(),
        (s) => {
          if (!cancelled && boundOwner.current === user.id) restore.current(s);
        },
        (m) => {
          if (!cancelled && boundOwner.current === user.id) setMeta(m);
        },
      );
      engine.current = sync;
      try {
        if (await sync.load()) {
          if (
            localStorage.getItem("routine-sync-workspace-owner") !== user.id
          ) {
            await sync.pause();
            setError(
              "Account changed. Choose explicitly whether to load cloud records or connect this device.",
            );
            return;
          }
          bindingReady.current = true;
          await sync.observe(latest.current);
          await sync.flush();
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    }
    const start = async () => {
      if (cancelled) return;
      const { data } = backend.auth.onAuthStateChange(() => {
        void bind();
      });
      unsubscribe = () => data.subscription.unsubscribe();
      void bind();
      await new Promise<void>((resolve) => {
        release = resolve;
      });
    };
    if (navigator.locks)
      void navigator.locks.request(
        "routine-builder-record-sync",
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            setError(
              "Another browser tab manages sync. Close it and reload here to take over.",
            );
            return;
          }
          await start();
        },
      );
    else void start();
    return () => {
      cancelled = true;
      unsubscribe?.();
      release?.();
      boundOwner.current = "";
      engine.current = null;
    };
  }, [backend]);
  useEffect(() => {
    if (!engine.current || !meta?.enabled || !bindingReady.current) return;
    void engine.current.observe(state).catch((e) => setError(e.message));
  }, [state, meta?.enabled]);
  useEffect(() => {
    const flush = () => {
      if (navigator.onLine && bindingReady.current)
        void engine.current
          ?.flush()
          .then(() => setError(""))
          .catch((e) => setError(e.message));
    };
    const interval = setInterval(flush, 15000);
    window.addEventListener("online", flush);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", flush);
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card padded">
      <h2>Automatic record sync</h2>
      {!account && error && (
        <p role="status" className="field-note">
          {error}
        </p>
      )}
      <p>
        Private to your account. Changes queue on this device and sync when
        connected. Grocery items and tracker entries merge separately;
        conflicting edits preserve both versions.
      </p>
      {!backend || !account ? (
        <p className="field-note">
          Connect Supabase and sign in first. Local logging continues without an
          account.
        </p>
      ) : (
        <>
          <div className="button-row">
            {!meta?.enabled ? (
              <>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (
                        !confirm(
                          "Enable private record sync using this device? This uploads your personal logs to your own account.",
                        )
                      )
                        return;
                      bindingReady.current = true;
                      await engine.current!.connect(latest.current, false);
                      localStorage.setItem(
                        "routine-sync-workspace-owner",
                        account,
                      );
                      await engine.current!.flush();
                    })
                  }
                >
                  Enable sync from this device
                </button>
                <button
                  className="button secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (
                        !confirm(
                          "Load your synced cloud records? Export this device first to keep a separate backup.",
                        )
                      )
                        return;
                      bindingReady.current = true;
                      await engine.current!.connect(latest.current, true);
                      localStorage.setItem(
                        "routine-sync-workspace-owner",
                        account,
                      );
                    })
                  }
                >
                  Load cloud records & connect
                </button>
              </>
            ) : (
              <>
                <button
                  className="button"
                  disabled={busy}
                  onClick={() => run(() => engine.current!.flush())}
                >
                  Sync now · {meta.outbox.length} queued
                </button>
                <button
                  className="button secondary"
                  onClick={() => run(() => engine.current!.pause())}
                >
                  Pause sync
                </button>
              </>
            )}
          </div>
          {error && (
            <p role="alert" className="form-error">
              {error}. Local changes remain on this device.
            </p>
          )}
          {meta?.conflicts.map((c) => (
            <section className="sync-conflict" key={c.operation.key}>
              <h3>Choose a version: {c.operation.key}</h3>
              <div className="two-columns">
                <div>
                  <small>This device</small>
                  <pre>{JSON.stringify(c.operation.value, null, 2)}</pre>
                </div>
                <div>
                  <small>Cloud</small>
                  <pre>{JSON.stringify(c.remote.value, null, 2)}</pre>
                </div>
              </div>
              <button
                className="button secondary"
                onClick={() =>
                  run(() => engine.current!.resolve(c.operation.key, "local"))
                }
              >
                Keep this device’s version
              </button>
              <button
                className="button secondary"
                onClick={() =>
                  run(() => engine.current!.resolve(c.operation.key, "remote"))
                }
              >
                Use cloud version
              </button>
            </section>
          ))}
          {meta && (
            <details className="sync-log">
              <summary>Sync log · {meta.log.length} recent actions</summary>
              {meta.log.map((l, i) => (
                <p key={i}>
                  <small>{new Date(l.at).toLocaleString()}</small> {l.message}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </section>
  );
}

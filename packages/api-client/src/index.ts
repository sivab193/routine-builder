import { createClient, type SupabaseClient } from "@supabase/supabase-js";
export * from "./record-sync";
export * from "./device-sync";
export * from './grocery-sync';
export * from "./notification-worker";
export function recordTransport(
  client: SupabaseClient,
  owner: string,
): import("./record-sync").SyncTransport {
  return {
    async pull() {
      const auth = await client.auth.getUser();
      if (auth.data.user?.id !== owner)
        throw Error("Sync paused: account changed.");
      const rows: import("@routine/core").SyncRow[] = [];
      for (let offset = 0; ; offset += 500) {
        const result = await client
          .from("sync_records")
          .select("key,value,revision,change_seq")
          .eq("owner_id", owner)
          .order("key")
          .range(offset, offset + 499);
        if (result.error) throw result.error;
        rows.push(...result.data);
        if (result.data.length < 500) return rows;
      }
    },
    async initialize(records) {
      const result = await client.rpc("initialize_sync", {
        claimed_owner: owner,
        records,
      });
      if (result.error) throw result.error;
    },
    async apply(operation) {
      const { data, error } = await client.rpc("apply_sync_operation", {
        claimed_owner: owner,
        operation_id: operation.id,
        record_key: operation.key,
        expected_revision: operation.expectedRevision,
        data: operation.value,
      });
      if (error) throw error;
      return data;
    },
  };
}
export function createBackend(
  url: string,
  key: string,
  storage?: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<void>;
    removeItem: (key: string) => Promise<void>;
  },
) {
  return createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: !storage,
      storage,
    },
  });
}
export interface SyncRecord {
  id: string;
  updated_at: string;
  device_id: string;
  payload: unknown;
}
export function resolveConflict(local: SyncRecord, remote: SyncRecord) {
  const a = Date.parse(local.updated_at),
    b = Date.parse(remote.updated_at);
  return a === b
    ? local.device_id.localeCompare(remote.device_id) > 0
      ? local
      : remote
    : a > b
      ? local
      : remote;
}

import { createClient } from "@supabase/supabase-js";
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

import { createClient } from "@supabase/supabase-js";
export interface PublicProfile {
  username: string;
  name: string;
  events: {
    id: string;
    title: string;
    at: string;
    timezone: string;
    recurrence: "none" | "weekly" | "monthly" | "yearly";
    category: string;
  }[];
}
export async function getPublicProfile(
  username: string,
): Promise<PublicProfile | null> {
  if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(username)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const db = createClient(url, key, {
    auth: { persistSession: false },
    global: {
      fetch: (url, options) => fetch(url, { ...options, cache: "no-store" }),
    },
  });
  const { data, error } = await db.rpc("public_profile", { slug: username });
  if (error || !data) return null;
  return data;
}

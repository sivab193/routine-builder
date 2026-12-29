import AsyncStorage from "@react-native-async-storage/async-storage";
import { createBackend } from "@routine/api-client";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL,
  key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const backend =
  url && key ? createBackend(url, key, AsyncStorage) : null;

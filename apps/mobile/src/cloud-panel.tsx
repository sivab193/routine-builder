import { useState, useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as WebBrowser from "expo-web-browser";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Alert,
  StyleSheet,
} from "react-native";
import * as Linking from "expo-linking";
import { backend } from "./cloud";
import { parseWorkspace, type State } from "@routine/core";
export default function CloudPanel({
  state,
  onRestore,
}: {
  state: State;
  onRestore: (s: State) => void;
}) {
  const [email, setEmail] = useState(""),
    [signed, setSigned] = useState(""),
    [revision, setRevision] = useState<number | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!backend) return;
    backend!.auth
      .getSession()
      .then((r) => setSigned(r.data.session?.user.email ?? ""));
    const { data } = backend!.auth.onAuthStateChange((_e, s) =>
      setSigned(s?.user.email ?? ""),
    );
    async function handle(url: string) {
      const hash = url.split("#")[1];
      if (!hash) return;
      const params = new URLSearchParams(hash);
      const access_token = params.get("access_token"),
        refresh_token = params.get("refresh_token");
      if (access_token && refresh_token) {
        const { error } = await backend!.auth.setSession({
          access_token,
          refresh_token,
        });
        if (error) Alert.alert("Sign-in failed", error.message);
      }
    }
    const sub = Linking.addEventListener("url", (e) => void handle(e.url));
    Linking.getInitialURL().then((url) => {
      if (url) return handle(url);
    });
    return () => {
      data.subscription.unsubscribe();
      sub.remove();
    };
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(
        "A small pause",
        (e as { message?: string }).message ??
          "Could not reach the cloud. Local data is safe.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function sync(load: boolean) {
    if (!backend) return;
    await run(async () => {
      const {
        data: { user },
      } = await backend!.auth.getUser();
      if (!user) throw Error("Sign in first.");
      const { data, error } = await backend!
        .from("workspaces")
        .select("*")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (error) throw error;
      if (load) {
        if (!data) throw Error("No cloud backup yet.");
        const parsed = parseWorkspace(data.payload);
        Alert.alert(
          "Restore cloud data?",
          "This replaces local data on this device.",
          [
            { text: "Cancel", style: "cancel" },
            {
              text: "Restore",
              onPress: () => {
                onRestore(parsed);
                setRevision(data.revision);
              },
            },
          ],
        );
        return;
      }
      if (data && revision === null) {
        setRevision(data.revision);
        throw Error(
          "A backup exists. Restore first, or tap Save again to explicitly replace it.",
        );
      }
      if (data && data.revision !== revision)
        throw Error("Another device has updated the backup. Restore first.");
      const result = await backend!.rpc("save_workspace", {
        data: parseWorkspace(state),
        expected_revision: data?.revision ?? 0,
        device: "mobile",
      });
      if (result.error) throw result.error;
      setRevision(result.data);
      Alert.alert("Saved", "Your private cloud backup is up to date.");
    });
  }
  if (!backend)
    return (
      <Text style={styles.note}>
        Cloud connection: add EXPO_PUBLIC_SUPABASE_URL and
        EXPO_PUBLIC_SUPABASE_ANON_KEY to your mobile environment.
      </Text>
    );
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Your account & private backup</Text>
      {signed ? (
        <>
          <Text style={styles.note}>{signed} · manual sync</Text>
          <Button
            text="Save private cloud backup"
            onPress={() => sync(false)}
            disabled={busy}
          />
          <Button
            text="Restore cloud backup"
            onPress={() => sync(true)}
            disabled={busy}
          />
          <Button
            text="Sign out"
            onPress={() =>
              run(async () => {
                const token = await AsyncStorage.getItem("routine-push-token");
                if (token) {
                  await backend!
                    .from("push_devices")
                    .delete()
                    .eq("expo_token", token);
                  await AsyncStorage.removeItem("routine-push-token");
                }
                await backend!.auth.signOut();
              })
            }
            disabled={busy}
          />
        </>
      ) : (
        <>
          <TextInput
            accessibilityLabel="Email for sign-in"
            value={email}
            onChangeText={setEmail}
            placeholder="Your email"
            placeholderTextColor="#7d8e70"
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
          />
          <Button
            text="Email me a sign-in link"
            disabled={busy}
            onPress={() =>
              run(async () => {
                const { error } = await backend!.auth.signInWithOtp({
                  email,
                  options: { emailRedirectTo: "routine-builder://" },
                });
                if (error) throw error;
                Alert.alert(
                  "Check your inbox",
                  "Open the sign-in link on this device.",
                );
              })
            }
          />
          {(["google", "apple"] as const).map((provider) => (
            <Button
              key={provider}
              text={"Continue with " + provider}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  const redirect = "routine-builder://";
                  const result = await backend!.auth.signInWithOAuth({
                    provider,
                    options: {
                      redirectTo: redirect,
                      skipBrowserRedirect: true,
                    },
                  });
                  if (result.error) throw result.error;
                  const response = await WebBrowser.openAuthSessionAsync(
                    result.data.url,
                    redirect,
                  );
                  if (response.type === "success") {
                    const fragment = response.url.split("#")[1];
                    if (fragment) {
                      const params = new URLSearchParams(fragment);
                      const access_token = params.get("access_token"),
                        refresh_token = params.get("refresh_token");
                      if (access_token && refresh_token) {
                        const saved = await backend!.auth.setSession({
                          access_token,
                          refresh_token,
                        });
                        if (saved.error) throw saved.error;
                      }
                    }
                  }
                })
              }
            />
          ))}
        </>
      )}
    </View>
  );
}
function Button({
  text,
  onPress,
  disabled,
}: {
  text: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={styles.button}>
      <Text style={{ color: "#c5dfa9", fontSize: 12 }}>{text}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: {
    backgroundColor: "#20291a",
    padding: 20,
    borderRadius: 12,
    marginTop: 20,
  },
  title: { fontSize: 16, color: "#e0ead6", marginBottom: 15 },
  note: { fontSize: 11, color: "#93a682", lineHeight: 20, marginVertical: 10 },
  input: {
    borderWidth: 1,
    borderColor: "#455538",
    borderRadius: 6,
    padding: 13,
    color: "#e0ead6",
  },
  button: {
    padding: 14,
    borderWidth: 1,
    borderColor: "#435535",
    borderRadius: 6,
    marginTop: 12,
  },
});

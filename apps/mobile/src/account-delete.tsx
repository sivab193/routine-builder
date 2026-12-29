import { Alert, View, Text } from "react-native";
import { pauseDeviceSync } from "@routine/api-client";
import { backend } from "./cloud";
import { NativeForm, native } from "./forms";
export default function AccountDelete() {
  if (!backend) return null;
  return (
    <View style={native.card}>
      <Text style={native.heading}>Delete hosted account</Text>
      <Text style={native.muted}>
        This permanently removes your signed-in account and owned hosted
        records. Local logs and exports stay on this device. Export first.
        Server configuration is required.
      </Text>
      <NativeForm
        title="Confirm account deletion"
        submit="Delete my hosted account"
        fields={[{ key: "confirmation", label: "Type DELETE to confirm" }]}
        onSave={async (v) => {
          if (v.confirmation !== "DELETE") throw Error("Type DELETE exactly.");
          const base = process.env.EXPO_PUBLIC_APP_URL;
          if (!base) throw Error("Set the deployed app URL first.");
          const url = new URL("/api/account", base);
          if (
            url.protocol !== "https:" &&
            !["localhost", "127.0.0.1"].includes(url.hostname)
          )
            throw Error("Account deletion requires an HTTPS deployment.");
          const {
            data: { session },
          } = await backend!.auth.getSession();
          if (!session) throw Error("Sign in first.");
          await new Promise<void>((resolve, reject) =>
            Alert.alert(
              "Permanently delete account?",
              "All owned hosted records will be removed. Local logs remain.",
              [
                { text: "Cancel", style: "cancel", onPress: () => resolve() },
                {
                  text: "Delete account",
                  style: "destructive",
                  onPress: () => {
                    void (async () => {
                      const current = await backend!.auth.getSession();
                      if (current.data.session?.user.id !== session.user.id)
                        throw Error(
                          "Account changed. Confirm deletion again for the current account.",
                        );
                      await pauseDeviceSync();
                      const result = await fetch(url, {
                        method: "DELETE",
                        headers: {
                          Authorization: "Bearer " + session.access_token,
                          "Content-Type": "application/json",
                        },
                        body: JSON.stringify({ confirmation: "DELETE" }),
                        signal: AbortSignal.timeout(30000),
                      });
                      if (!result.ok)
                        throw Error(
                          (await result.json()).error ??
                            "Account deletion failed.",
                        );
                      await backend!.auth.signOut();
                      resolve();
                    })().catch(reject);
                  },
                },
              ],
              { cancelable: true, onDismiss: () => resolve() },
            ),
          );
        }}
      />
    </View>
  );
}

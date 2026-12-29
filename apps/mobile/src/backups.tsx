import { View, Text, Alert } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { parseWorkspace, type State } from "@routine/core";
import { pauseDeviceSync } from "@routine/api-client";
import { NativeButton, native } from "./forms";
export default function NativeBackups({
  state,
  onRestore,
}: {
  state: State;
  onRestore: (s: State) => void;
}) {
  return (
    <View style={native.card}>
      <Text style={native.heading}>Your data, on your terms</Text>
      <NativeButton
        text="Export backup file"
        onPress={async () => {
          try {
            const file = new File(Paths.cache, "routine-builder-backup.json");
            file.write(JSON.stringify(state, null, 2));
            if (await Sharing.isAvailableAsync())
              await Sharing.shareAsync(file.uri, {
                mimeType: "application/json",
                dialogTitle: "Save your Routine Builder backup",
              });
            else Alert.alert("Backup prepared", file.uri);
          } catch (e) {
            Alert.alert("Could not export", (e as Error).message);
          }
        }}
      />
      <NativeButton
        text="Import a backup file"
        onPress={async () => {
          try {
            const result = await DocumentPicker.getDocumentAsync({
              type: ["application/json", "text/plain"],
              copyToCacheDirectory: true,
            });
            if (result.canceled) return;
            const file = new File(result.assets[0].uri);
            if (file.size > 15 * 1024 * 1024)
              throw Error("Choose a backup smaller than 15 MB.");
            const parsed = parseWorkspace(JSON.parse(await file.text()));
            Alert.alert(
              "Replace local workspace?",
              "Export the current workspace first if you need both versions.",
              [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Restore",
                  onPress: () => {
                    void pauseDeviceSync()
                      .then(() => onRestore(parsed))
                      .catch((e) =>
                        Alert.alert("Could not pause sync", e.message),
                      );
                  },
                },
              ],
            );
          } catch (e) {
            Alert.alert("Backup unavailable", (e as Error).message);
          }
        }}
      />
      <NativeButton
        text="Delete local workspace"
        onPress={() =>
          Alert.alert(
            "Delete local data?",
            "This removes logs on this device. Cloud records are unaffected.",
            [
              { text: "Cancel", style: "cancel" },
              {
                text: "Delete",
                style: "destructive",
                onPress: () => {
                  void pauseDeviceSync()
                    .then(() => import("@routine/core"))
                    .then((core) => onRestore(core.initialState()))
                    .catch((e) =>
                      Alert.alert("Could not pause sync", e.message),
                    );
                },
              },
            ],
          )
        }
      />
    </View>
  );
}

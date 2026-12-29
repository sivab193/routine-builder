import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { NativeButton } from "./forms";
export default function PhotoButton({
  onPhoto,
}: {
  onPhoto: (url: string) => void;
}) {
  return (
    <NativeButton
      text="Attach photo"
      onPress={async () => {
        try {
          const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.35,
            base64: true,
            allowsEditing: true,
            aspect: [1, 1],
          });
          if (result.canceled) return;
          const asset = result.assets[0];
          if (!asset.base64)
            throw Error("The selected photo could not be read.");
          if (asset.base64.length > 450000)
            throw Error("Choose a smaller photo or crop more closely.");
          onPhoto("data:image/jpeg;base64," + asset.base64);
        } catch (e) {
          Alert.alert("Photo unavailable", (e as Error).message);
        }
      }}
    />
  );
}

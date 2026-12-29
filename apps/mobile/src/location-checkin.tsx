import * as Location from "expo-location";
import * as Crypto from "expo-crypto";
import type { State } from "@routine/core";
import { NativeForm } from "./forms";
export default function ForegroundCheckin({
  update,
}: {
  update: (fn: (s: State) => State) => void;
}) {
  return (
    <NativeForm
      title="Update location · only when you tap"
      submit="Update location"
      fields={[
        { key: "label", label: "Place label" },
        { key: "note", label: "Location note", optional: true },
        {
          key: "precision",
          label: "Location precision",
          options: ["area", "label", "exact"],
        },
        {
          key: "hours",
          label: "Expires after hours",
          options: ["4", "1", "24"],
        },
      ]}
      onSave={async (v) => {
        let lat: number | undefined, lng: number | undefined;
        if (v.precision !== "label") {
          const permission = await Location.requestForegroundPermissionsAsync();
          if (!permission.granted)
            throw Error(
              "Location permission was not granted. You can use label-only instead.",
            );
          const point = await Location.getCurrentPositionAsync({
            accuracy:
              v.precision === "exact"
                ? Location.Accuracy.High
                : Location.Accuracy.Balanced,
          });
          lat =
            v.precision === "exact"
              ? point.coords.latitude
              : Math.round(point.coords.latitude * 10) / 10;
          lng =
            v.precision === "exact"
              ? point.coords.longitude
              : Math.round(point.coords.longitude * 10) / 10;
        }
        update((s) => ({
          ...s,
          checkins: [
            {
              id: Crypto.randomUUID(),
              at: new Date().toISOString(),
              label: v.label,
              note: v.note,
              precision: v.precision as "area",
              lat,
              lng,
              expiresAt: new Date(
                Date.now() + Number(v.hours) * 3600000,
              ).toISOString(),
              audience: [],
            },
            ...s.checkins,
          ],
        }));
      }}
    />
  );
}

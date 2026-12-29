import { useState } from "react";
import { View, Text, TextInput } from "react-native";
import * as Crypto from "expo-crypto";
import { searchFoods, foodNutrition, type State } from "@routine/core";
import { NativeButton, native } from "./forms";
export default function NativeFoodSearch({
  update,
  today,
}: {
  update: (fn: (s: State) => State) => void;
  today: string;
}) {
  const [query, setQuery] = useState(""),
    [grams, setGrams] = useState("100"),
    [status, setStatus] = useState("");
  return (
    <View style={native.card}>
      <Text style={native.heading}>Offline food search</Text>
      <Text style={native.muted}>
        USDA FoodData Central · CC0. Choose a raw/cooked description and your
        actual portion.
      </Text>
      <TextInput
        accessibilityLabel="Search food database"
        style={native.input}
        value={query}
        onChangeText={setQuery}
        placeholder="Rice, lentils, yogurt…"
        placeholderTextColor="#7f926f"
      />
      <Text style={native.label}>Weight in grams</Text>
      <TextInput
        accessibilityLabel="Food weight in grams"
        style={native.input}
        value={grams}
        onChangeText={setGrams}
        keyboardType="decimal-pad"
      />
      {searchFoods(query, 15).map((f) => (
        <View style={native.row} key={f.id}>
          <Text style={native.text}>{f.name}</Text>
          <Text style={native.muted}>{f.kcal} kcal / 100 g</Text>
          <NativeButton
            text="Log this food"
            onPress={() => {
              try {
                const nutrition = foodNutrition(f, Number(grams));
                update((s) => ({
                  ...s,
                  meals: [
                    ...s.meals,
                    {
                      id: Crypto.randomUUID(),
                      date: today,
                      name: f.name + ` (${grams} g)`,
                      type: "Snack",
                      ...nutrition,
                    },
                  ],
                }));
                setStatus("Logged " + f.name);
              } catch (e) {
                setStatus((e as Error).message);
              }
            }}
          />
        </View>
      ))}
      <Text style={native.muted}>{status}</Text>
    </View>
  );
}

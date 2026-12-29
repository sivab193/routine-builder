import { Text, View } from "react-native";
import { uid, zonedDateTime, fuelEfficiency, type State } from "@routine/core";
import { NativeForm, NativeButton, native } from "./forms";
type Props = {
  state: State;
  update: (fn: (s: State) => State) => void;
  today: string;
};
export function NativeSavings({ state, update, today }: Props) {
  return (
    <>
      <NativeForm
        title="A savings goal"
        fields={[
          { key: "name", label: "Goal name" },
          { key: "target", label: "Target amount", type: "number" },
          { key: "currency", label: "Goal currency", options: ["USD", "INR"] },
        ]}
        onSave={(v) => {
          if (Number(v.target) <= 0) throw Error("Set a positive target.");
          update((s) => ({
            ...s,
            goals: [
              ...s.goals,
              {
                id: uid(),
                name: v.name,
                target: Number(v.target),
                current: 0,
                currency: v.currency as "USD",
              },
            ],
          }));
        }}
      />
      {state.goals.map((g) => (
        <View style={native.card} key={g.id}>
          <Text style={native.heading}>{g.name}</Text>
          <Text style={native.text}>
            {g.current} / {g.target} {g.currency}
          </Text>
          <NativeForm
            title={"Contribute to " + g.name}
            fields={[
              { key: "amount", label: "Contribution amount", type: "number" },
            ]}
            onSave={(v) => {
              const amount = Number(v.amount);
              if (amount <= 0) throw Error("Use a positive contribution.");
              update((s) => {
                s.goals.find((x) => x.id === g.id)!.current += amount;
                s.transactions.push({
                  id: uid(),
                  date: today,
                  name: "Saving · " + g.name,
                  amount,
                  currency: g.currency,
                  kind: "saving",
                  category: "Goals",
                });
                return s;
              });
            }}
          />
        </View>
      ))}
    </>
  );
}
export function NativeVehiclePlans({ state, update, today }: Props) {
  return (
    <>
      {!!state.vehicles.length && (
        <>
          <NativeForm
            title="Log a fuel fill"
            fields={[
              {
                key: "vehicle",
                label: "Fuel vehicle",
                options: state.vehicles.map((v) => v.name),
              },
              { key: "date", label: "Fill date", type: "date", value: today },
              { key: "odometer", label: "Odometer km", type: "number" },
              { key: "litres", label: "Litres", type: "number" },
              { key: "cost", label: "Fuel cost", type: "number" },
              {
                key: "currency",
                label: "Fuel currency",
                options: ["USD", "INR"],
              },
              { key: "full", label: "Full tank", options: ["Yes", "No"] },
            ]}
            onSave={(v) => {
              const vehicle = state.vehicles.find((x) => x.name === v.vehicle)!,
                odometer = Number(v.odometer);
              if (
                Number(v.litres) <= 0 ||
                odometer <
                  Math.max(
                    0,
                    ...state.planning.fuel
                      .filter((x) => x.vehicleId === vehicle.id)
                      .map((x) => x.odometer),
                  )
              )
                throw Error("Use positive litres and an increasing odometer.");
              update((s) => {
                const id = uid();
                s.planning.fuel.push({
                  id,
                  vehicleId: vehicle.id,
                  date: v.date,
                  odometer,
                  litres: Number(v.litres),
                  cost: Number(v.cost),
                  currency: v.currency as "USD",
                  fullTank: v.full === "Yes",
                });
                s.vehicles.find((x) => x.id === vehicle.id)!.odometer =
                  Math.max(vehicle.odometer, odometer);
                if (Number(v.cost) > 0)
                  s.transactions.push({
                    id: "fuel:" + id,
                    date: v.date,
                    name: "Fuel · " + vehicle.name,
                    amount: Number(v.cost),
                    currency: v.currency as "USD",
                    kind: "expense",
                    category: "Transport",
                  });
                return s;
              });
            }}
          />
          {state.vehicles.map((v) => {
            const efficiency = fuelEfficiency(state.planning.fuel, v.id);
            return (
              <Text style={native.text} key={v.id}>
                {v.name}:{" "}
                {efficiency
                  ? efficiency.kmPerLitre.toFixed(2) + " km/L"
                  : "Two full-tank logs reveal efficiency"}
              </Text>
            );
          })}
          <NativeForm
            title="Remember maintenance"
            fields={[
              {
                key: "vehicle",
                label: "Maintenance vehicle",
                options: state.vehicles.map((v) => v.name),
              },
              { key: "title", label: "Maintenance task" },
              { key: "date", label: "Due date", type: "date", optional: true },
              {
                key: "km",
                label: "Due odometer km",
                type: "number",
                optional: true,
              },
            ]}
            onSave={(v) => {
              if (!v.date && !v.km)
                throw Error("Set a date or odometer target.");
              update((s) => {
                s.planning.maintenance.push({
                  id: uid(),
                  vehicleId: s.vehicles.find((x) => x.name === v.vehicle)!.id,
                  title: v.title,
                  dueDate: v.date || undefined,
                  dueKm: v.km ? Number(v.km) : undefined,
                  done: false,
                });
                return s;
              });
            }}
          />
          {state.planning.maintenance.map((m) => (
            <View style={native.card} key={m.id}>
              <Text style={native.text}>
                {m.title} · {m.dueDate ?? "Odometer"} · {m.dueKm ?? "—"} km
              </Text>
              <NativeButton
                text={m.done ? "Completed ✓" : "Mark complete"}
                onPress={() =>
                  update((s) => {
                    s.planning.maintenance.find((x) => x.id === m.id)!.done =
                      !m.done;
                    return s;
                  })
                }
              />
            </View>
          ))}
        </>
      )}
      {!!state.trips.length && (
        <NativeForm
          title="Add an itinerary item"
          fields={[
            {
              key: "trip",
              label: "Itinerary trip",
              options: state.trips.map((t) => t.title),
            },
            { key: "title", label: "Itinerary title" },
            {
              key: "kind",
              label: "Itinerary kind",
              options: ["flight", "train", "hotel", "activity"],
            },
            {
              key: "date",
              label: "Itinerary date",
              type: "date",
              value: today,
            },
            { key: "time", label: "Local time", type: "time", value: "12:00" },
            { key: "zone", label: "Timezone", value: state.profile.timezone },
            { key: "notes", label: "Details", optional: true },
          ]}
          onSave={(v) => {
            const at = zonedDateTime(
              v.date + "T" + v.time,
              v.zone,
            ).toISOString();
            update((s) => {
              const id = uid();
              s.planning.itinerary.push({
                id,
                tripId: s.trips.find((x) => x.title === v.trip)!.id,
                title: v.title,
                kind: v.kind as "flight",
                at,
                timezone: v.zone,
                notes: v.notes,
              });
              s.events.push({
                id: "itinerary:" + id,
                title: v.title,
                at,
                timezone: v.zone,
                category: "Trip",
                recurrence: "none",
                visibility: "private",
                reminders: [1440, 120],
              });
              return s;
            });
          }}
        />
      )}
      {state.planning.itinerary.map((i) => (
        <View style={native.card} key={i.id}>
          <Text style={native.heading}>{i.title}</Text>
          <Text style={native.text}>
            {i.kind} ·{" "}
            {new Date(i.at).toLocaleString("en", { timeZone: i.timezone })} ·{" "}
            {i.timezone}
          </Text>
          <Text style={native.muted}>{i.notes}</Text>
        </View>
      ))}
    </>
  );
}

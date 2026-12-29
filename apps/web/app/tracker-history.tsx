"use client";
import { trackerCSV, trackerProgress, type Tracker } from "@routine/core";
import { Sparkline } from "./components";
export default function TrackerHistory({
  tracker,
  today,
}: {
  tracker: Tracker;
  today: string;
}) {
  const numeric = tracker.fields.find((f) => f.type === "number");
  return (
    <div className="tracker-goal">
      <p>
        Today: {trackerProgress(tracker, today)}
        {tracker.goal ? " / " + tracker.goal : ""} {tracker.fields[0]?.unit}
      </p>
      {numeric && (
        <Sparkline
          values={tracker.entries
            .slice(0, 30)
            .reverse()
            .map((e) => Number(e.values[numeric.id]))
            .filter(Number.isFinite)}
          label={tracker.name + " recent history"}
        />
      )}
      <button
        className="text-button"
        onClick={() => {
          const url = URL.createObjectURL(
              new Blob([trackerCSV(tracker)], {
                type: "text/csv;charset=utf-8",
              }),
            ),
            a = document.createElement("a");
          a.href = url;
          a.download = tracker.name.replace(/[^a-z0-9_-]/gi, "-") + ".csv";
          a.click();
          URL.revokeObjectURL(url);
        }}
      >
        Export tracker CSV
      </button>
    </div>
  );
}

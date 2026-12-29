"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main style={{ padding: 48, margin: 0, width: "100%" }}>
      <h1>A small pause.</h1>
      <p>
        Your saved data is still on this device. Try reopening your workspace.
      </p>
      <button className="button" onClick={reset} style={{ marginTop: 24 }}>
        Try again
      </button>
    </main>
  );
}

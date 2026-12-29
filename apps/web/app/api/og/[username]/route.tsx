import { ImageResponse } from "next/og";
import { getPublicProfile } from "../../../public-profile-data";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ username: string }> },
) {
  const { username } = await params,
    profile = await getPublicProfile(username);
  if (!profile) return new Response("Profile unavailable", { status: 404 });
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 70,
        width: "100%",
        height: "100%",
        background: "#10120f",
        color: "#f0f1e9",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", fontSize: 40, color: "#c4ed91" }}>
        routine.
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 25 }}>
        <div style={{ display: "flex", fontSize: 68 }}>
          {profile.name || profile.username}
        </div>
        <div style={{ display: "flex", fontSize: 32, color: "#a4b495" }}>
          {profile.events[0]?.title ?? "A little better, every day."}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: 24, color: "#c4ed91" }}>
        {profile.events.length} moments to keep · @{profile.username}
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "no-store" } },
  );
}

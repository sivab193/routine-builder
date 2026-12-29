"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { nextOccurrence } from "@routine/core";
import type { PublicProfile } from "../public-profile-data";
export default function CountdownProfile({
  profile,
  initialNow,
}: {
  profile: PublicProfile;
  initialNow: string;
}) {
  const [now, setNow] = useState(() => new Date(initialNow));
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="public-profile">
      <Link className="brand" href="/">
        routine<span className="brand-dot">.</span>
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">MOMENTS SHARED WITH YOU</div>
          <h1>
            {profile.name || profile.username}
            <span className="heading-dot">.</span>
          </h1>
          <p>
            @{profile.username} · {profile.events.length} public moments
          </p>
        </div>
      </div>
      <div className="cards-grid">
        {profile.events.map((e) => {
          const at = nextOccurrence(
              { ...e, visibility: "public", reminders: [] },
              now,
            ),
            seconds = Math.abs(Math.floor((+at - +now) / 1000));
          return (
            <section className="card padded" key={e.id}>
              <span className="pill">{e.category}</span>
              <h2>{e.title}</h2>
              <div className="big-number">
                {Math.floor(seconds / 86400)}
                <small> days {at < now ? "since" : "to go"}</small>
              </div>
              <p>
                {Math.floor((seconds % 86400) / 3600)} hours ·{" "}
                {Math.floor((seconds % 3600) / 60)} minutes · {seconds % 60}{" "}
                seconds
              </p>
              <small>
                {at.toLocaleString("en", { timeZone: e.timezone })} ·{" "}
                {e.timezone}
              </small>
            </section>
          );
        })}
      </div>
      {!profile.events.length && <p>No public moments at the moment.</p>}
      <footer>A little structure. A lot of room to be you.</footer>
    </div>
  );
}

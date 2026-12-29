"use client";
import { useState, useEffect } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
export default function ActivityDiscussion({
  backend,
  activityId,
  user,
}: {
  backend: SupabaseClient;
  activityId: string;
  user: string;
}) {
  const [reactions, setReactions] = useState<
      { user_id: string; emoji: string }[]
    >([]),
    [comments, setComments] = useState<
      { id: string; user_id: string; body: string }[]
    >([]),
    [body, setBody] = useState(""),
    [error, setError] = useState("");
  async function load() {
    const [r, c] = await Promise.all([
      backend
        .from("reactions")
        .select("user_id,emoji")
        .eq("activity_id", activityId),
      backend
        .from("comments")
        .select("id,user_id,body")
        .eq("activity_id", activityId)
        .order("created_at"),
    ]);
    if (r.error || c.error) {
      setError("This activity is no longer available.");
      setComments([]);
      setReactions([]);
      return;
    }
    setReactions(r.data);
    setComments(c.data);
  }
  useEffect(() => {
    void load();
  }, [activityId]);
  return (
    <div className="activity-discussion">
      <div className="button-row">
        {["💪", "👏", "❤️"].map((emoji) => (
          <button
            className="reaction"
            key={emoji}
            onClick={async () => {
              const exists = reactions.find(
                (r) => r.user_id === user && r.emoji === emoji,
              );
              const result = exists
                ? await backend
                    .from("reactions")
                    .delete()
                    .eq("activity_id", activityId)
                    .eq("user_id", user)
                : await backend
                    .from("reactions")
                    .upsert({ activity_id: activityId, user_id: user, emoji });
              if (result.error) setError(result.error.message);
              else await load();
            }}
          >
            {emoji} {reactions.filter((r) => r.emoji === emoji).length || ""}
          </button>
        ))}
      </div>
      {comments.map((c) => (
        <div className="list-row" key={c.id}>
          <p className="grow">{c.body}</p>
          {c.user_id === user && (
            <button
              className="text-button"
              onClick={async () => {
                await backend.from("comments").delete().eq("id", c.id);
                await load();
              }}
            >
              Delete comment
            </button>
          )}
        </div>
      ))}
      <form
        className="discussion-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!body.trim()) return;
          const result = await backend.from("comments").insert({
            activity_id: activityId,
            user_id: user,
            body: body.trim(),
          });
          if (result.error) setError(result.error.message);
          else {
            setBody("");
            await load();
          }
        }}
      >
        <input
          aria-label="Add a circle comment"
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="A little encouragement…"
        />
        <button className="text-button">Post comment</button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

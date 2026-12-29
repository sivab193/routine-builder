import { createClient } from "@supabase/supabase-js";
export async function DELETE(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service)
    return Response.json(
      {
        error:
          "Hosted account deletion needs the server database configuration.",
      },
      { status: 503 },
    );
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token)
    return Response.json({ error: "Sign in first." }, { status: 401 });
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Confirm deletion." }, { status: 400 });
  }
  if (!body || body.confirmation !== "DELETE")
    return Response.json({ error: "Type DELETE to confirm." }, { status: 400 });
  const auth = createClient(url, anon, { auth: { persistSession: false } }),
    { data, error } = await auth.auth.getUser(token);
  if (error || !data.user)
    return Response.json(
      { error: "Session expired. Sign in again." },
      { status: 401 },
    );
  const db = createClient(url, service, { auth: { persistSession: false } }),
    result = await db.auth.admin.deleteUser(data.user.id);
  if (result.error)
    return Response.json(
      { error: "Account deletion failed. Your local backup is unchanged." },
      { status: 500 },
    );
  return Response.json({ deleted: true });
}

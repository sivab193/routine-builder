import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(
  `create schema auth; create role authenticated; create role anon; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`,
);
let sql = await readFile(
  "supabase/migrations/202612290001_foundation.sql",
  "utf8",
);
sql = sql.replace("create extension if not exists pgcrypto;", "");
await db.exec(sql);
await db.exec(
  await readFile("supabase/migrations/202612290002_circles.sql", "utf8"),
);
await db.exec(
  "grant usage on schema public to authenticated;grant select,insert,update,delete on all tables in schema public to authenticated;",
);
const owner = "00000000-0000-0000-0000-000000000001",
  friend = "00000000-0000-0000-0000-000000000002",
  outsider = "00000000-0000-0000-0000-000000000003",
  circle = "10000000-0000-0000-0000-000000000001";
await db.exec(
  `insert into auth.users(id,email) values('${owner}','owner@test.invalid'),('${friend}','friend@test.invalid'),('${outsider}','outsider@test.invalid');insert into public.circles(id,owner_id,name) values('${circle}','${owner}','Family');insert into public.circle_members values('${circle}','${friend}','member');`,
);
async function asUser(user) {
  await db.exec(
    `reset role;set role authenticated;select set_config('request.jwt.claim.sub','${user}',false);`,
  );
}
async function yes(query, expected, label) {
  const r = await db.query(query);
  assert.equal(Object.values(r.rows[0])[0], expected, label);
  console.log("PASS", label);
}
await asUser(friend);
for (const module of [
  "gym",
  "meals",
  "groceries",
  "wardrobe",
  "events",
  "finance",
  "travel",
  "custom",
])
  await yes(
    `select public.can_view('${owner}','${module}')`,
    false,
    `${module} private by default`,
  );
await db.exec("reset role;");
await db.exec(
  `insert into public.share_grants(owner_id,circle_id,module,level,detail) values('${owner}','${circle}','gym','nudge','summary');insert into public.module_records(owner_id,module,kind,payload,device_id) values('${owner}','gym','workout','{"private":"full diary"}','test');insert into public.workspaces(owner_id,payload,device_id) values('${owner}','{}','test');insert into public.activity(owner_id,circle_id,module,summary) values('${owner}','${circle}','gym','{"title":"Workout complete"}'),('${owner}','${circle}','meals','{"title":"Private meal"}');`,
);
await asUser(friend);
await yes(
  `select public.can_view('${owner}','gym')`,
  true,
  "granted summary readable",
);
await yes(
  `select public.can_access('${owner}','gym','edit')`,
  false,
  "nudge cannot edit",
);
await yes(
  `select count(*)::int from public.module_records`,
  0,
  "summary never reads raw diary",
);
await yes(
  `select count(*)::int from public.workspaces`,
  0,
  "workspace remains private",
);
await yes(
  `select count(*)::int from public.activity`,
  1,
  "feed excludes non-granted modules",
);
await asUser(outsider);
await yes(
  `select count(*)::int from public.activity`,
  0,
  "outsider cannot read feed",
);
await asUser(owner);
await yes(
  `select count(*)::int from public.module_records`,
  1,
  "owner reads own records",
);
await yes(
  `select public.save_workspace('{"test":true}',1,'test')`,
  2,
  "optimistic save advances revision",
);
let conflict = false;
try {
  await db.query(`select public.save_workspace('{}',1,'other')`);
} catch (e) {
  conflict = e.message.includes("SYNC_CONFLICT");
}
assert.ok(conflict, "stale saves must reject");
console.log("PASS stale saves reject without overwriting");
await db.exec("reset role;");
await db.exec("update public.share_grants set revoked_at=now()");
await asUser(friend);
await yes(
  `select count(*)::int from public.activity`,
  0,
  "revocation hides historical feed",
);
await db.exec("reset role;");
await db.exec(
  `insert into public.checkins(id,owner_id,precision,place_label,expires_at) values('30000000-0000-0000-0000-000000000001','${owner}','label','Home',now()+interval '4 hours'),('30000000-0000-0000-0000-000000000002','${owner}','label','Old',now()-interval '1 hour');insert into public.checkin_audience values('30000000-0000-0000-0000-000000000001','${friend}'),('30000000-0000-0000-0000-000000000002','${friend}');`,
);
await asUser(friend);
await yes(
  "select count(*)::int from public.checkins",
  1,
  "check-ins require explicit audience and cannot outlive expiry",
);
await asUser(outsider);
await yes(
  "select count(*)::int from public.checkins",
  0,
  "location never shared through bulk module access",
);
// Exercise real invite and departure RPCs, not only pure permission helpers.
await asUser(owner);
await db.exec(
  `insert into public.circle_invites(id,circle_id,created_by,uses_remaining) values('40000000-0000-0000-0000-000000000001','${circle}','${owner}',1);`,
);
await asUser(outsider);
await yes(
  `select public.join_circle('40000000-0000-0000-0000-000000000001')::text`,
  circle,
  "valid invite joins the intended circle",
);
await yes(
  `select public.can_view('${owner}','finance')`,
  false,
  "joining never creates default grants",
);
await db.exec(
  `insert into public.share_grants(owner_id,circle_id,module,level,detail) values('${outsider}','${circle}','travel','view','summary')`,
);
await db.exec(
  `delete from public.circle_members where circle_id='${circle}' and user_id='${outsider}'`,
);
await asUser(owner);
await yes(
  `select public.can_view('${outsider}','travel')`,
  false,
  "departure revokes outgoing sharing immediately",
);
await asUser(friend);
let exhausted = false;
try {
  await db.query(
    `select public.join_circle('40000000-0000-0000-0000-000000000001')`,
  );
} catch (error) {
  exhausted = error.message.includes("Invite expired or unavailable");
}
assert.ok(exhausted, "exhausted invite must reject");
console.log("PASS invite usage limit enforced");
await db.close();
console.log("All database policy checks passed.");

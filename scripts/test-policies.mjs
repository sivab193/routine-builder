import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
process.on("uncaughtException", (error) => {
  console.error("SQL policy test failed:", error.message);
  if (error.query) console.error(String(error.query).slice(0, 500));
  process.exit(1);
});
await db.exec(
  `create schema auth; create role authenticated; create role anon; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;`,
);
for (const file of (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort())
  await db.exec(
    (await readFile("supabase/migrations/" + file, "utf8")).replace(
      "create extension if not exists pgcrypto;",
      "",
    ),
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
async function denies(sql, label) {
  let failed = false;
  try {
    await db.query(sql);
  } catch {
    failed = true;
  }
  assert.ok(failed, label);
  console.log("PASS", label);
}
await asUser(owner);
await db.query(`select public.initialize_sync($1,$2)`, [
  owner,
  { "settings/version": 1, "settings/profile": { name: "Owner" } },
]);
await yes(
  `select count(*)::int from public.sync_records`,
  2,
  "sync bootstrap is atomic and owner readable",
);
const operation = "50000000-0000-0000-0000-000000000001";
await yes(
  `select public.apply_sync_operation('${owner}','${operation}','water/test',0,'250')->>'status'`,
  "ok",
  "record operation accepted",
);
await yes(
  `select (public.apply_sync_operation('${owner}','${operation}','water/test',0,'250')->'row'->>'revision')::int`,
  1,
  "record retry returns original receipt",
);
await yes(
  `select public.apply_sync_operation('${owner}','50000000-0000-0000-0000-000000000002','water/test',0,'500')->>'status'`,
  "conflict",
  "stale record revisions preserve remote value",
);
await asUser(friend);
await yes(
  "select count(*)::int from public.sync_records",
  0,
  "circle grants never expose private sync records",
);
await denies(
  `select public.apply_sync_operation('${owner}','50000000-0000-0000-0000-000000000003','water/test',1,'0')`,
  "account-switch writes are rejected on server",
);
await asUser(owner);
const shared = (
  await db.query(
    `select public.share_grocery_list($1,'Weekly shared',$2) as id`,
    [
      circle,
      [{ name: "Milk", quantity: "1 L", category: "Dairy", checked: false }],
    ],
  )
).rows[0].id;
const item = (
  await db.query(`select id from public.shared_items where list_id=$1`, [
    shared,
  ])
).rows[0].id;
await asUser(friend);
await yes(
  `select count(*)::int from public.shared_items`,
  1,
  "scoped edit grant reads its shared grocery list",
);
await yes(
  `select public.mutate_grocery('${friend}','${shared}','${item}','60000000-0000-0000-0000-000000000001','check',1,'{"checked":true}')->>'status'`,
  "ok",
  "collaborator can check one grocery item",
);
await yes(
  `select checked_by::text from public.shared_items where id='${item}'`,
  friend,
  "check-offs record the real actor",
);
await yes(
  `select public.mutate_grocery('${friend}','${shared}','${item}','60000000-0000-0000-0000-000000000002','check',1,'{"checked":false}')->>'status'`,
  "conflict",
  "shared-item stale writes are not silently overwritten",
);
await asUser(outsider);
await yes(
  `select count(*)::int from public.shared_items`,
  0,
  "outsider cannot enumerate shared grocery items",
);
await denies(
  `select public.mutate_grocery('${outsider}','${shared}','${item}','60000000-0000-0000-0000-000000000003','check',2,'{"checked":false}')`,
  "outsider cannot mutate groceries",
);
await asUser(owner);
await db.query(
  `update public.share_grants set level='view' where scope_id=$1`,
  [shared],
);
await asUser(friend);
await denies(
  `select public.mutate_grocery('${friend}','${shared}','${item}','60000000-0000-0000-0000-000000000004','check',2,'{"checked":false}')`,
  "view-only grocery grants cannot edit",
);
await asUser(owner);
await db.query(
  `update public.share_grants set revoked_at=now() where scope_id=$1`,
  [shared],
);
await asUser(friend);
await yes(
  "select count(*)::int from public.shared_items",
  0,
  "revocation hides all scoped grocery history",
);
await asUser(owner);
await db.query(`select public.set_share_grant($1,'gym','nudge','summary')`, [
  circle,
]);
await db.exec(
  `insert into public.notification_preferences(owner_id,timezone,quiet_start,quiet_end,preferences) values('${owner}','UTC',(now()::time-interval '1 hour')::time,(now()::time+interval '1 hour')::time,'{"circle":true,"channels":["email"]}') on conflict(owner_id) do update set preferences=excluded.preferences`,
);
await asUser(friend);
const nudge = (
  await db.query(`select public.send_nudge($1,$2,'gym') as id`, [circle, owner])
).rows[0].id;
await yes(
  `select scheduled_for>now() from public.nudges where id='${nudge}'`,
  true,
  "quiet hours defer social nudges",
);
await denies(
  `select public.send_nudge('${circle}','${owner}','gym')`,
  "one daily nudge per actor, recipient and module enforced",
);
await asUser(owner);
await yes(
  `select count(*)::int from public.reminder_jobs where payload->>'kind'='circle'`,
  1,
  "allowed nudge queues one configured delivery",
);
await denies(
  "select * from public.claim_reminders(30)",
  "clients cannot claim or dispatch notification jobs",
);
await db.exec("reset role;");
await yes(
  `select public.can_deliver_job(id) from public.reminder_jobs where payload->>'kind'='circle'`,
  true,
  "queued nudge rechecks current permission",
);
await asUser(owner);
await db.query(`select public.set_share_grant($1,'gym','private','summary')`, [
  circle,
]);
await db.exec("reset role;");
await yes(
  `select public.can_deliver_job(id) from public.reminder_jobs where payload->>'kind'='circle'`,
  false,
  "revocation also cancels permission for pending delivery",
);
await asUser(owner);
await db.exec(
  `select public.share_checkin('30000000-0000-0000-0000-000000000001',array['${friend}']::uuid[])`,
);
await asUser(friend);
await yes(
  "select count(*)::int from public.checkins",
  1,
  "explicit check-in recipient can read unexpired update",
);
await asUser(owner);
await db.exec(
  `select public.share_checkin('30000000-0000-0000-0000-000000000001',array[]::uuid[])`,
);
await asUser(friend);
await yes(
  "select count(*)::int from public.checkins",
  0,
  "replacing the check-in audience revokes previous recipients",
);
await asUser(owner);
await denies(
  `select public.share_checkin('30000000-0000-0000-0000-000000000001',array['${outsider}']::uuid[])`,
  "check-in sharing rejects people outside connected circles",
);
await db.query(`select public.set_username('routine-test-owner')`);
await db.query(
  `select public.publish_countdown('birthday','Birthday','2027-01-01T12:00Z','UTC','yearly','Birthday')`,
);
await db.exec("reset role;set role anon;");
await yes(
  `select public.public_profile('routine-test-owner')->>'username'`,
  "routine-test-owner",
  "anonymous profile RPC exposes an explicitly created profile",
);
await yes(
  `select jsonb_array_length(public.public_profile('routine-test-owner')->'events')`,
  1,
  "public profile contains only published event copies",
);
await denies(
  `select count(*)::int from public.sync_records`,
  "anonymous callers cannot read sync records",
);
await asUser(owner);
await db.exec(`delete from public.public_countdowns`);
await db.exec("reset role;set role anon;");
await yes(
  `select jsonb_array_length(public.public_profile('routine-test-owner')->'events')`,
  0,
  "unpublishing removes countdown immediately",
);
await asUser(owner);
await db.query(
  `insert into public.challenges(id,circle_id,creator_id,title,module,target,starts_on,ends_on) values('70000000-0000-0000-0000-000000000001',$1,$2,'Train together','gym',10,'2026-12-01','2027-01-31')`,
  [circle, owner],
);
await asUser(friend);
await db.exec(
  `insert into public.challenge_members(challenge_id,user_id) values('70000000-0000-0000-0000-000000000001','${friend}')`,
);
await db.exec(
  `select public.update_challenge('70000000-0000-0000-0000-000000000001',3)`,
);
await yes(
  `select progress::int from public.challenge_members where user_id='${friend}'`,
  3,
  "explicit challenge participation shares bounded progress",
);
await denies(
  `select public.update_challenge('70000000-0000-0000-0000-000000000001',30)`,
  "challenge progress cannot exceed target",
);
await asUser(outsider);
await yes(
  "select count(*)::int from public.challenge_members",
  0,
  "challenge leaderboards remain within their circle",
);
await asUser(outsider);
await db.exec("select public.unpublish_profile()");
await db.exec("reset role;set role anon;");
await yes(
  `select public.public_profile('routine-test-owner')->>'username'`,
  "routine-test-owner",
  "another account cannot remove the owner public profile",
);
await asUser(owner);
await db.exec(
  `select public.publish_countdown('public-again','Public copy','2027-01-01T12:00Z','UTC','none','Personal')`,
);
await db.exec("select public.unpublish_profile()");
await yes(
  "select count(*)::int from public.public_countdowns",
  0,
  "removing a profile removes its published copies",
);
await db.exec("reset role;set role anon;");
await yes(
  `select public.public_profile('routine-test-owner') is null`,
  true,
  "removed public profiles are unavailable anonymously",
);
await denies(
  "select public.unpublish_profile()",
  "anonymous users cannot execute profile removal",
);
await db.close();
console.log("All database policy checks passed.");

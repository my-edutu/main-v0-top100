import { readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const database = process.env.TOP100_COMMUNITY_TEST_DB;
const pool = database ? new Pool({ host: "/tmp", database }) : null;

describe.runIf(Boolean(database))("Project100 community database", () => {
  const [amara, bola, outsider, staff] = Array.from({ length: 4 }, () => randomUUID());
  let group: string;
  let other: string;
  beforeAll(async () => {
    if (!database?.startsWith("top100_community_test_")) throw new Error("Use an isolated local community test database.");
    await pool!.query(`create table public.profiles(
      id uuid primary key, full_name text, avatar_url text, membership_status text, notification_prefs jsonb, email text,
      role text not null default 'user', is_public boolean not null default true, created_at timestamptz default now()
    );
    create table public.dm_conversations(id uuid primary key);
    create table public.awardees(name text, profile_id uuid, email text);
    create table public.user_notifications(
      id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id),
      title text, body text, category text, cta_label text, cta_url text, delivered_at timestamptz, metadata jsonb
    );
    grant select, insert on public.user_notifications to service_role;
    grant select, insert, update on public.profiles to service_role;`);

    for (const migration of [
      "20261001100000_onboarding_burst_safety.sql",
      "20261031012629_project100_impact_groups.sql",
      "20261201071339_project100_community_governance.sql",
      "20261201120000_project100_community_reminders.sql",
      "20261201120500_project100_lock_member_goals.sql",
      "20261201121000_project100_community_announcements.sql",
      "20261201170000_project100_leader_goals.sql",
      "20261202081109_project100_referral_access.sql",
      "20261202083558_project100_guest_funding_hardening.sql",
      "20261202105716_project100_impact_profiles.sql",
      "20261202110611_project100_optional_guest_referrals.sql",
      "20261202111429_project100_impact_bio.sql",
      "20261203090000_project100_admin_participants.sql",
      "20261204120000_project100_unlimited_referrals.sql",
      "20261204130000_project100_community_outreach.sql",
      "20261204131000_project100_withdrawals.sql",
      "20261205090000_project100_signup_country.sql",
      "20261207160834_project100_guest_membership_residence.sql",
    ]) {
      await pool!.query(readFileSync(`supabase/migrations/${migration}`, "utf8"));
    }
    await pool!.query("insert into public.profiles(id,full_name,membership_status,email) values ($1,'Amara','approved','amara@example.test'),($2,'Bola','approved','bola@example.test'),($3,'Outsider','approved','outside@example.test')", [amara, bola, outsider]);
    await pool!.query("insert into public.profiles(id,full_name,role) values ($1,'Programme staff','admin')", [staff]);
    group = (await pool!.query("select id from project100_support_groups where state='Lagos'")).rows[0].id;
    other = (await pool!.query("select id from project100_support_groups where state='Kaduna'")).rows[0].id;
    await pool!.query("insert into project100_support_memberships(member_id,group_id,residence_country) values ($1,$4,'Nigeria'),($2,$4,'Nigeria'),($3,$5,'Nigeria')", [amara, bola, outsider, group, other]);
  });
  afterAll(async () => { await pool?.end(); });

  async function snapshot(member: string, groupId: string | null = group) {
    return (await pool!.query("select project100_community_snapshot($1,$2) as result", [member, groupId])).rows[0].result;
  }

  function act(member: string, action: string, details: object = {}, groupId: string | null = group) {
    return pool!.query("select project100_community_action($1,$2,$3,$4)", [member, groupId, action, details]);
  }

  it("reserves a withdrawal at seven of ten donors and records one staff payment", async () => {
    const db=await pool!.connect();
    try {
      await db.query("begin");
      const g = (await db.query("select id from project100_support_groups where state='Kano'")).rows[0].id;
      const donors = Array.from({length:10},()=>randomUUID());
      const head = donors[0], rid = randomUUID(), account = '0000123456';
      for (const donor of donors) {
        await db.query("insert into profiles(id,full_name,membership_status) values($1,'Test donor','approved')",[donor]);
        await db.query("insert into project100_support_memberships(member_id,group_id,residence_country) values($1,$2,'Nigeria')",[donor,g]);
      }
      for (const donor of [...donors,head]) {
        await db.query(`insert into project100_support_contributions(member_id,group_id,currency,amount_minor,status,paid_at,donor_name,
          payer_email,display_name,attribution,idempotency_key,reference) values($1,$2,'NGN',10000,'paid',now(),'Donor','test@example.test',
          'Anonymous','personal',gen_random_uuid(),gen_random_uuid()::text)`,[donor,g]);
      }
      await db.query("select project100_community_action($1,$2,'stand','{}')",[head,g]);
      await db.query("select project100_community_action($1,$2,'vote',$3)",[head,g,{candidateId:head}]);
      const change = (actor:string,action:string,details:object={}) => db.query("select project100_withdrawal_action($1,$2,$3)",[actor,g,{id:rid,action,...details}]);
      const request = {currency:'NGN',amountMinor:100000,payee:'Local school',bank:'Test bank',account,purpose:'School books'};
      await db.query("savepoint rejected_action");
      await expect(change(donors[1],'request',request)).rejects.toThrow(/head/);
      await db.query("rollback to savepoint rejected_action");
      await change(head,'request',request);
      await change(head,'request',request);
      await db.query("savepoint rejected_action");
      await expect(change(head,'request',{...request,account:'1234123456'})).rejects.toThrow(/already used/);
      await db.query("rollback to savepoint rejected_action");
      expect((await db.query("select count(*)::int as count from member_email_outbox where kind='project100_withdrawal_vote' and metadata->>'withdrawalId'=$1",[rid])).rows[0].count).toBe(10);
      await db.query("savepoint rejected_action");
      await expect(change(outsider,'vote',{approve:true})).rejects.toThrow();
      await db.query("rollback to savepoint rejected_action");
      const listed = async () => (await db.query("select project100_withdrawal_list($1,$2) as items",[head,g])).rows[0].items[0];
      for(const donor of [...donors.slice(0,6),head]) await change(donor,'vote',{approve:true});
      expect(await listed()).toMatchObject({donors:10,approvals:6,status:'voting',last_four:'3456'});
      expect(JSON.stringify(await listed())).not.toContain(account);
      await db.query("savepoint rejected_action");
      await expect(change(staff,'claim')).rejects.toThrow();
      await db.query("rollback to savepoint rejected_action");
      await change(donors[6],'vote',{approve:true});
      expect(await listed()).toMatchObject({status:'authorized',approvals:7});
      expect((await db.query("select project100_available_funds($1,'NGN') as n",[g])).rows[0].n).toBe('10000');
      const staffJobs=await db.query("select count(*)::int as n from member_email_outbox where kind='project100_withdrawal_ready' and recipient_id=$1",[staff]);
      expect(staffJobs.rows[0].n).toBe(1);
      await db.query("savepoint rejected_action");
      await expect(change(head,'claim')).rejects.toThrow();
      await db.query("rollback to savepoint rejected_action");
      await change(staff,'claim');
      await change(staff,'paid',{reference:'BACHS-TEST-1'});
      await change(staff,'paid',{reference:'BACHS-TEST-1'});
      expect(await listed()).toMatchObject({status:'paid'});
      expect((await db.query("select project100_available_funds($1,'NGN') as n",[g])).rows[0].n).toBe('10000');
      expect((await db.query("select count(*)::int as n from project100_support_spending where idempotency_key=$1",[rid])).rows[0].n).toBe(0);
      await change(staff,'delivered',{evidence:'Test school receipt'});
      await change(staff,'delivered',{evidence:'Test school receipt'});
      expect((await db.query("select project100_available_funds($1,'NGN') as n",[g])).rows[0].n).toBe('10000');
      expect((await db.query("select count(*)::int as n from project100_support_spending where idempotency_key=$1",[rid])).rows[0].n).toBe(1);
      expect((await db.query("select has_table_privilege('authenticated','project100_receiving_accounts','select') as readable")).rows[0].readable).toBe(false);
    } finally {
      await db.query("rollback");
      db.release();
    }
  });

  it("reports all participants and counts only confirmed money in each currency", async () => {
    const db = await pool!.connect();
    try {
      await db.query("begin");
      await db.query("insert into awardees(name,profile_id) values ('Amara',$1)", [amara]);
      for (const [currency, status, amount] of [["USD", "paid", 500], ["NGN", "paid", 35000], ["USD", "pending", 700]]) {
        await db.query(`insert into project100_support_contributions
          (member_id,group_id,amount_minor,currency,status,paid_at,donor_name,payer_email,display_name,attribution,idempotency_key,reference)
          values ($1,$2,$3,$4,$5,case when $5='paid' then now() end,'Amara','a@example.test','Anonymous supporter','personal',gen_random_uuid(),gen_random_uuid()::text)`,
          [amara, other, amount, currency, status]);
      }
      const report = await db.query("select kind,community,payments,ngn,usd from project100_admin_participants where id=$1", [amara]);
      expect(report.rows).toEqual([{ kind: "Awardee", community: "Lagos", payments: "2", ngn: "35000", usd: "500" }]);
      expect((await db.query("select payments from project100_admin_participants where id=$1", [bola])).rows[0].payments).toBe("0");
      for (const role of ["anon", "authenticated", "service_role"]) {
        expect((await db.query("select has_table_privilege($1,'project100_admin_participants','select') as allowed", [role])).rows[0].allowed).toBe(role === "service_role");
      }
    } finally {
      await db.query("rollback");
      db.release();
    }
  });

  it("records completion once per account", async () => {
    expect(await snapshot(amara, null)).toEqual({ completed: false });
    await Promise.all([act(amara, "complete-welcome", {}, null), act(amara, "complete-welcome", {}, null)]);
    expect(await snapshot(amara, null)).toEqual({ completed: true });
    expect(await snapshot(bola, null)).toEqual({ completed: false });
  });

  it("computes the target and protects a shared goal against stale concurrent changes", async () => {
    const goal = { children: 10, costMinor: 3040, currency: "USD", revision: 0 };
    const denied = { code: "42501", message: "Only the elected community leader can set the goal." };
    await expect(act(amara, "set-goal", goal)).rejects.toMatchObject(denied);
    await act(amara, "stand");
    await act(bola, "stand");
    await act(amara, "vote", { candidateId: amara });
    await act(bola, "vote", { candidateId: bola });
    await expect(act(amara, "set-goal", goal)).rejects.toMatchObject(denied);
    await act(bola, "vote", { candidateId: amara });
    await expect(act(bola, "set-goal", goal)).rejects.toMatchObject(denied);
    const results = await Promise.allSettled([act(amara, "set-goal", goal), act(amara, "set-goal", goal)]);
    expect(results.map(entry => entry.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await snapshot(amara)).goal).toEqual({ ...goal, targetMinor: 30400, revision: 1 });
    await expect(act(outsider, "set-goal", { ...goal, revision: 1 })).rejects.toThrow(/Join this community/);
    await expect(snapshot(outsider)).rejects.toThrow(/Join this community/);
  });

  it("locks a saved goal to members and lets staff correct it with a current revision", async () => {
    const correction = { children: 12, costMinor: 3040, currency: "USD", revision: 1 };
    await expect(act(amara, "set-goal", correction)).rejects.toThrow(/already been set/);

    const update = (actor: string, input: object) => pool!.query(
      "select project100_admin_update_community_goal($1,$2,$3)", [actor, group, input],
    );
    await expect(update(amara, correction)).rejects.toThrow(/Administrator access/);
    await update(staff, correction);
    expect((await snapshot(amara)).goal).toEqual({ ...correction, targetMinor: 36480, revision: 2 });
    await expect(update(staff, correction)).rejects.toThrow(/changed/);
  });

  it("atomically limits reminders to opted-in group peers with a rolling cooldown", async () => {
    const send = async (actor: string) => {
      const client = await pool!.connect();
      try {
        await client.query("set role service_role");
        return (await client.query("select enqueue_project100_community_reminders($1,$2) as result", [actor, group])).rows[0].result;
      } finally {
        await client.query("reset role");
        client.release();
      }
    };
    expect(await send(amara)).toEqual({ queued: 0, onCooldown: false });
    await expect(send(outsider)).rejects.toThrow(/Join this community/);
    await pool!.query(`update profiles set notification_prefs = '{"project100CommunityReminders":true}' where id in ($1,$2)`, [bola, outsider]);
    const attempts = await Promise.all([send(amara), send(amara)]);
    expect(attempts).toContainEqual({ queued: 1, onCooldown: false });
    expect(attempts).toContainEqual({ queued: 0, onCooldown: true });
    const jobs = await pool!.query("select recipient_id, conversation_id from member_email_outbox where kind = 'project100_community_reminder'");
    expect(jobs.rows).toEqual([{ recipient_id: bola, conversation_id: null }]);
    await pool!.query("update member_email_outbox set created_at = now() - interval '8 days'");
    expect(await send(amara)).toEqual({ queued: 1, onCooldown: false });
  });

  it("publishes announcements exactly once, scoped by group and live email consent", async () => {
    const invoke = async (actor: string, input: object, preview = false) => {
      const client = await pool!.connect();
      try {
        await client.query("set role service_role");
        return (await client.query("select project100_community_announcement($1,$2,$3,$4) as result", [actor, group, input, preview])).rows[0].result;
      } finally {
        await client.query("reset role");
        client.release();
      }
    };
    const setEmail = (member: string, enabled: boolean) => pool!.query(
      "update profiles set notification_prefs=jsonb_build_object('project100CommunityReminders',$2::boolean) where id=$1", [member, enabled],
    );
    await Promise.all([setEmail(amara, false), setEmail(bola, true), setEmail(outsider, true)]);
    await expect(invoke(amara, {}, true)).rejects.toThrow(/Administrator access/);
    const audience = await invoke(staff, {}, true);
    expect(audience).toMatchObject({ members: 2, emailOptIns: 1 });
    const draft = { requestId: randomUUID(), audienceVersion: audience.audienceVersion, subject: "Meetup", message: "Bring your suggestions.", inApp: true, email: true };
    await setEmail(bola, false);
    await expect(invoke(staff, draft)).rejects.toThrow(/audience changed/);
    await setEmail(bola, true);
    expect(await Promise.all([invoke(staff, draft), invoke(staff, draft)])).toEqual([{ notified: 2, queued: 1 }, { notified: 2, queued: 1 }]);
    await expect(invoke(staff, { ...draft, subject: "A different message" })).rejects.toThrow(/different details/);
    const alerts = await pool!.query("select user_id,title,category from user_notifications order by user_id");
    expect(alerts.rows).toEqual([amara, bola].sort().map(user_id => ({ user_id, title: "Meetup", category: "project100" })));
    const emails = await pool!.query("select recipient_id, metadata->>'message' as message from member_email_outbox where metadata->>'announcementId'=$1", [draft.requestId]);
    expect(emails.rows).toEqual([{ recipient_id: bola, message: draft.message }]);
  });

  it("shows journey uploads only inside the uploader's community", async () => {
    await pool!.query(`insert into project100_support_updates(group_id,author_id,author_name,caption,image_path,members_only)
      values ($1,$2,'Amara','Journey photo','private.webp',true), ($1,$2,'Amara','Published story',null,false)`, [group, amara]);
    const captions = async (member: string, admin = false) => {
      const result = await pool!.query("select project100_impact_snapshot($1,$2,$3) as result", [member, group, admin]);
      return result.rows[0].result.updates.map((update: { caption: string }) => update.caption).sort();
    };
    expect(await captions(amara)).toEqual(["Journey photo", "Published story"]);
    expect(await captions(outsider)).toEqual(["Published story"]);
    expect(await captions(staff, true)).toEqual(["Journey photo", "Published story"]);
  });

  it("keeps one private vote per member and only counts eligible local candidates and voters", async () => {
    await act(amara, "stand");
    await act(bola, "stand");
    await act(outsider, "stand", {}, other);
    await expect(act(amara, "vote", { candidateId: outsider })).rejects.toThrow(/active candidate/);
    await act(amara, "vote", { candidateId: bola });
    await act(amara, "vote", { candidateId: amara });
    await act(bola, "vote", { candidateId: amara });
    expect((await snapshot(amara)).candidates).toEqual([
      { id: amara, name: "Amara", votes: 2 }, { id: bola, name: "Bola", votes: 0 },
    ]);
    expect((await snapshot(amara)).myVote).toBe(amara);
    await pool!.query("update project100_support_memberships set group_id=$1 where member_id=$2", [other, bola]);
    expect((await snapshot(amara)).candidates).toEqual([{ id: amara, name: "Amara", votes: 1 }]);
    await act(amara, "withdraw");
    expect((await snapshot(amara)).myVote).toBeNull();
    expect((await snapshot(amara)).candidates).toEqual([]);
  });

  it("keeps community controls off the public database API", async () => {
    const result = await pool!.query(`select
      has_function_privilege('authenticated','public.project100_community_snapshot(uuid,uuid)','execute') as member_rpc,
      has_table_privilege('anon','public.project100_community_votes','select') as anon_votes,
      has_function_privilege('service_role','public.project100_community_action(uuid,uuid,text,jsonb)','execute') as service_rpc`);
    expect(result.rows[0]).toEqual({ member_rpc: false, anon_votes: false, service_rpc: true });
  });

  it("admits only verified guests through a shared referral and uses ordinary group rules", async () => {
    const { rows: [referral] } = await pool!.query(
      "insert into project100_referral_codes(token_hash,label,max_uses,created_by) values ($1,'Test link',1,$2) returning id", ["a".repeat(64), staff],
    );
    const begin = async (link: string, email: string, code: string | null) => (
      await pool!.query("select project100_begin_guest_link($1,$2,'Project100 Guest',$3) as result", [link.repeat(64), email, code])
    ).rows[0].result;
    const redeem = async (link: string, session: string) => (
      await pool!.query("select project100_redeem_guest_link($1,$2) as result", [link.repeat(64), session.repeat(64)])
    ).rows[0].result;
    expect(await begin("b", "guest@example.test", "f".repeat(64))).toBe("invalid_referral");
    expect(await begin("b", "guest@example.test", "a".repeat(64))).toBe("send");
    expect(await begin("c", "other-guest@example.test", "a".repeat(64))).toBe("send");
    const results = await Promise.all([redeem("b", "d"), redeem("c", "e")]);
    expect(results.every(Boolean)).toBe(true);
    expect(new Set(results).size).toBe(2);
    const member = results[0] as string;
    const guestEmail = "guest@example.test";
    expect(await redeem("b", "f")).toBeNull();
    const identity = (await pool!.query(
      "select role, membership_status, email, is_public from profiles where id=$1", [member],
    )).rows[0];
    expect(identity).toEqual({ role: "guest", membership_status: "pending", email: null, is_public: false });
    expect((await pool!.query("select use_count from project100_referral_codes where id=$1", [referral.id])).rows[0].use_count).toBe(2);
    await expect(snapshot(member)).rejects.toThrow(/Join this community/);

    await pool!.query("insert into project100_support_memberships(member_id,group_id,residence_country) values ($1,$2,'Nigeria')", [member, group]);
    await act(member, "stand");
    await act(member, "vote", { candidateId: member });
    expect((await snapshot(member)).candidates).toContainEqual({ id: member, name: "Project100 Guest", votes: 1 });
    await expect(snapshot(member, other)).rejects.toThrow(/Join this community/);

    const donation = { groupId: group, amountMinor: 123400, currency: "NGN", attribution: "personal", anonymous: true, idempotencyKey: randomUUID() };
    const reserve = async () => (await pool!.query(
      "select id from reserve_project100_contribution($1,$2,'Guest',$3,false)", [member, donation, guestEmail],
    )).rows[0].id;
    const donationId = await reserve();
    expect(await reserve()).toBe(donationId);
    const total = async (person: string, community: string) => (await pool!.query(
      "select project100_member_funding_total($1,$2) as value", [person, community],
    )).rows[0].value;
    const settle = (event: string, status: string) => pool!.query(
      "select settle_project100_contribution($1,$2,$3,'guest-charge')", [donationId, event, status],
    );
    expect(await total(member, group)).toEqual({ NGN: 0, USD: 0 });
    await Promise.all([settle("guest-paid", "paid"), settle("guest-paid", "paid")]);
    expect(await total(member, group)).toEqual({ NGN: 123400, USD: 0 });
    expect(await total(member, other)).toEqual({ NGN: 0, USD: 0 });
    expect(await total(outsider, group)).toEqual({ NGN: 0, USD: 0 });
    await settle("guest-refund", "needs_review");
    await settle("guest-late-paid", "paid");
    expect(await total(member, group)).toEqual({ NGN: 0, USD: 0 });

    await pool!.query("update project100_referral_codes set revoked_at=now() where id=$1", [referral.id]);
    expect(await begin("0", "new-guest@example.test", "a".repeat(64))).toBe("invalid_referral");
    expect(await begin("0", guestEmail, null)).toBe("send");
    expect(await redeem("0", "1")).toBe(member);
    const session = async () => (await pool!.query("select project100_guest_profile($1) as result", ["1".repeat(64)])).rows[0].result;
    expect(await session()).toMatchObject({ id: member, email: guestEmail });
    await pool!.query("update project100_guest_accounts set revoked_at=now() where profile_id=$1", [member]);
    expect(await session()).toBeNull();
    await expect(snapshot(member)).rejects.toThrow(/Join this community/);

    const privileges = await pool!.query(`select
      has_function_privilege('anon','public.project100_guest_profile(text)','execute') as anon_account,
      has_function_privilege('authenticated','public.project100_redeem_guest_link(text,text)','execute') as member_redeem,
      has_table_privilege('anon','public.project100_referral_codes','select') as anon_codes`);
    expect(privileges.rows[0]).toEqual({ anon_account: false, member_redeem: false, anon_codes: false });
  });
  it("admits 251 verified guests with one referral and rejects outstanding links after expiry", async () => {
    const code = createHash("sha256").update("shared-referral").digest("hex");
    await pool!.query("insert into project100_referral_codes(token_hash,label,created_by) values ($1,'Shared referral',$2)", [code, staff]);
    const started = await pool!.query(`select project100_begin_guest_link(repeat(md5(i::text),2),
      'shared-' || i || '@example.test','Shared guest',$1) as decision from generate_series(1,252) i`, [code]);
    expect(started.rows.every(row => row.decision === "send")).toBe(true);
    const joined = await pool!.query(`select project100_redeem_guest_link(repeat(md5(i::text),2),
      repeat(md5('session-' || i),2)) as id from generate_series(1,251) i`);
    expect(joined.rows.every(row => row.id)).toBe(true);
    expect(new Set(joined.rows.map(row => row.id)).size).toBe(251);
    const expired = await pool!.query(`update project100_referral_codes set created_at=now()-interval '15 days',
      expires_at=now()-interval '1 hour' where token_hash=$1 returning use_count`, [code]);
    expect(expired.rows[0].use_count).toBe(251);
    const last = await pool!.query("select project100_redeem_guest_link(repeat(md5('252'),2),repeat(md5('last-session'),2)) as id");
    expect(last.rows[0].id).toBeNull();
  });

  it("opens direct guest registration and assigns new invitees to the inviter’s community after verification", async () => {
    const query = (sql: string, args: unknown[]) => pool!.query(sql, args).then(result => result.rows[0]);
    const hash = (value: string) => createHash("sha256").update(value).digest("hex");
    const begin = (link: string, email: string, name: string | null, code: string | null) =>
      query("select project100_begin_guest_link($1,$2,$3,$4,'Brazil') as decision", [hash(link), email, name, code]);
    const verify = (link: string) => query("select project100_redeem_guest_link($1,$2) as id", [hash(link), hash(randomUUID())]);
    const groupOf = (member: string) => query("select group_id, residence_country from project100_support_memberships where member_id=$1", [member]);
    const direct = "direct@example.test", invited = "invited@example.test";
    expect((await begin("unknown-signin", direct, null, null)).decision).toBe("ignore");
    expect((await begin("signup", direct, "Direct Guest", null)).decision).toBe("send");
    expect(await query("select profile_id from project100_guest_accounts where email=$1", [direct])).toBeUndefined();
    const directGuest = await verify("signup");
    expect(directGuest.id).toBeTruthy();
    expect(await groupOf(directGuest.id)).toBeUndefined();

    const code = "9".repeat(64);
    await query("insert into project100_referral_codes(token_hash,label,max_uses,created_by) values($1,'Member invite',2,$2)", [code, amara]);
    expect((await begin("invite", invited, "Invited Guest", code)).decision).toBe("send");
    const guest = await verify("invite");
    expect(await groupOf(guest.id)).toEqual({ group_id: group, residence_country: "Brazil" });
    expect((await verify("invite")).id).toBeNull();
    await query("insert into project100_support_memberships(member_id,group_id,residence_country) values($1,$2,'Unspecified')", [directGuest.id, other]);
    expect((await begin("returning", direct, "Direct Guest", code)).decision).toBe("send");
    expect((await verify("returning")).id).toBe(directGuest.id);
    expect(await groupOf(directGuest.id)).toEqual({ group_id: other, residence_country: "Brazil" });
    expect(await query("select role, is_public, membership_status from profiles where id=$1", [directGuest.id]))
      .toEqual({ role: "guest", is_public: false, membership_status: "pending" });
    expect(await query("select profile_id from awardees where profile_id=$1", [directGuest.id])).toBeUndefined();
    expect((await query("select use_count from project100_referral_codes where token_hash=$1", [code])).use_count).toBe(1);
  });

  it("shares only opted-in community stories and disables a published profile immediately", async () => {
    const key = randomUUID();
    const shared = async () => (await pool!.query("select project100_shared_profile($1) as profile", [key])).rows[0].profile;
    expect(await shared()).toBeNull();
    await pool!.query("update project100_support_memberships set share_key=$1 where member_id=$2", [key, amara]);
    await pool!.query(`insert into project100_support_updates(group_id,author_id,author_name,caption,public_story)
      values ($1,$3,'Author','Public visit',true),($2,$3,'Author','Other community',true)`, [group, other, amara]);
    expect((await shared()).bio).toBe("");
    await pool!.query("update project100_support_memberships set impact_bio=$2 where member_id=$1", [amara, "I help children return to school."]);
    await pool!.query("update profiles set avatar_url=$2 where id=$1", [amara, "/member-photo.jpg"]);
    const profile = await shared();
    expect(profile.bio).toBe("I help children return to school.");
    expect(profile.avatar).toBe("/member-photo.jpg");
    expect(Object.keys(profile).sort()).toEqual(["avatar", "bio", "children", "community", "name", "stories"]);
    expect(profile.name).toBe("Amara");
    expect(profile.children).toBe(12);
    expect(profile.stories.map((story: { caption: string }) => story.caption)).toEqual(["Public visit"]);
    await pool!.query("update project100_support_memberships set share_key=null where member_id=$1", [amara]);
    expect(await shared()).toBeNull();
  });
  it("welcomes assigned participants once per group and preserves the old worker contract", async () => {
    const db=await pool!.connect();
    try {
      await db.query("begin");
      const id = randomUUID();
      await db.query("insert into profiles(id,role,membership_status) values ($1,'user','approved')",[id]);
      await db.query("insert into project100_support_memberships(member_id,group_id,residence_country) values ($1,$2,'Nigeria')",[id,group]);
      const move = (actor:string,from:string,to:string) => db.query("select project100_assign_participant($1,$2,$3,$4)",[actor,id,to,from]);
      await db.query("savepoint rejected_action");
      await expect(move(outsider,group,other)).rejects.toThrow();
      await db.query("rollback to savepoint rejected_action");
      await move(staff,group,other);
      await db.query("savepoint rejected_action");
      await expect(move(staff,group,other)).rejects.toThrow(/changed/);
      await db.query("rollback to savepoint rejected_action");
      await move(staff,other,group);
      const jobs = await db.query("select metadata->>'groupId' as location from member_email_outbox where kind='project100_group_welcome' and recipient_id=$1",[id]);
      expect(jobs.rows.map(row=>row.location).sort()).toEqual([group,other].sort());
      expect((await db.query("select count(*)::int as n from claim_member_email_outbox(50) where kind='project100_group_welcome'")).rows[0].n).toBe(0);
    } finally {
      await db.query("rollback");
      db.release();
    }
  });


});

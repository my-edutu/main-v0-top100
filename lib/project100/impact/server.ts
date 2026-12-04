import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { ImpactPhotoError, readImpactPhoto } from "./images";
import { project100CheckoutConfig } from "./checkout-config";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { isAdminRole } from "@/lib/types/roles";
import { signedMediaUrl, uploadMedia, deleteMedia } from "@/lib/media/storage";
import {
  canonicalCountry,
  matchNigeriaState,
  planImpactGroups,
  rankImpactCountries,
} from "./grouping";
import { joinSchema, projectSchema, readImpactUpdateDraft, spendingSchema } from "./validation";
import { AFRICAN_APPLICANT_COUNTRIES } from "@/lib/dashboard/top100-moment-countries";
import { isImpactDestination, type ImpactCurrency, type ImpactReportGoals, type ImpactTotals, type ImpactView } from "./types";

export type ImpactDB = ReturnType<typeof createAdminClient>;
export class ImpactError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function impactErrorResponse(error: unknown) {
  if (error instanceof SyntaxError)
    return NextResponse.json(
      { message: "Invalid request body." },
      { status: 400 },
    );
  if (error instanceof ZodError)
    return NextResponse.json(
      {
        message: error.issues[0]?.message ?? "Check the details and try again.",
      },
      { status: 400 },
    );
  if (error instanceof ImpactError)
    return NextResponse.json(
      { message: error.message },
      { status: error.status },
    );
  console.error("[project100-impact] Operation unavailable.");
  return NextResponse.json(
    { message: "Project100 could not load. Please try again shortly." },
    { status: 503 },
  );
}
export function checkDB(error: { code?: string; message?: string } | null) {
  if (!error) return;
  if (["42P01", "PGRST202", "PGRST205"].includes(error.code ?? ""))
    throw new ImpactError(
      "Project100 support groups are being prepared. Please check back soon.",
      503,
    );
  const known = [
    "Not enough confirmed support in this currency",
    "This checkout is already reserved for different details",
    "This group is not accepting support",
    "Spending request already used",
    "New support must go to your joined group",
  ];
  if (known.some((message) => error.message?.includes(message)))
    throw new ImpactError(
      known.find((message) => error.message?.includes(message))!,
      409,
    );
  throw new Error("Project100 database operation failed");
}
export async function impactProfile(db: ImpactDB, memberId: string) {
  const { data, error } = await db
    .from("profiles")
    .select("id,full_name,email,membership_status,role,location")
    .eq("id", memberId)
    .single();
  checkDB(error);
  if (data?.role === "guest" && data.membership_status === "pending") {
    const access = await db.rpc("project100_member_can_participate", {
      p_member: data.id, p_role: data.role, p_status: data.membership_status,
    });
    checkDB(access.error);
    if (access.data === true) return data;
  }
  if (
    !data ||
    (!isAdminRole(data.role) && data.membership_status !== "approved")
  )
    throw new ImpactError(
      "An approved membership is required to join Project100.",
      403,
    );
  return data as {
    id: string;
    full_name: string | null;
    email: string | null;
    membership_status: string;
    role: string;
    location: string | null;
  };
}
export async function loadImpact(
  db: ImpactDB,
  memberId: string,
  groupId?: string,
  admin = false,
): Promise<ImpactView> {
  if (groupId) z.guid().parse(groupId);
  const { data, error } = await db.rpc("project100_impact_snapshot", {
    p_member: memberId,
    p_group: groupId ?? null,
    p_admin: admin,
  });
  checkDB(error);
  if (!data) throw new Error("No impact snapshot");
  const view = data as Omit<ImpactView, "updates"> & {
    updates: (ImpactView["updates"][number] & { image_path?: string | null })[];
  };
  // Sign private images for this authenticated response; never expose raw storage paths.
  view.updates = await Promise.all(
    view.updates.map(async ({ image_path, ...update }) => {
      if (!image_path) return { ...update, image_url: null };
      try {
        return {
          ...update,
          image_url: await signedMediaUrl("project100-images", image_path, 900),
        };
      } catch {
        return { ...update, image_url: null, image_unavailable: true };
      }
    }),
  );
  if (!admin && groupId && view.membership?.group_id === groupId) {
    const [peersResult, contact] = await Promise.all([db
      .from("project100_support_memberships")
      .select("profiles!inner(full_name)")
      .eq("group_id", groupId)
      .neq("member_id", memberId)
      .eq("profiles.is_public", true)
      .eq("profiles.membership_status", "approved")
      .order("member_id")
      .limit(100), db.from("project100_group_contacts").select("whatsapp_url").eq("group_id",groupId).maybeSingle()]);
    const { data: peers, error: peersError } = peersResult;
    checkDB(peersError);
    checkDB(contact.error);
    view.communityWhatsapp = contact.data?.whatsapp_url ?? null;
    view.memberNames = (
      (peers ?? []) as unknown as { profiles: { full_name: string | null } }[]
    ).flatMap(({ profiles }) => {
      const name = profiles.full_name?.trim();
      return name ? [name] : [];
    });
  }
  for (const total of [
    view.totals.raised,
    view.totals.spent,
    ...view.groups.flatMap((g) => [g.raised, g.spent]),
  ]) {
    if (!Number.isSafeInteger(total.NGN) || !Number.isSafeInteger(total.USD))
      throw new Error("Unsupported impact amount");
  }
  return {
    ...view,
    checkoutEnabled: Boolean(project100CheckoutConfig()),
  };
}

export async function loadMemberContributionTotal(
  db: ImpactDB,
  memberId: string,
  groupId: string,
  recent: ImpactView["contributions"],
): Promise<ImpactTotals | null> {
  const total: ImpactTotals = { NGN: 0, USD: 0 };
  // The member snapshot contains at most 100 records across all communities.
  if (recent.length < 100) {
    for (const entry of recent) {
      if (entry.group_id === groupId && entry.status === "paid" && entry.paid_at) {
        total[entry.currency] += entry.amount_minor;
      }
    }
    return Number.isSafeInteger(total.NGN) && Number.isSafeInteger(total.USD) ? total : null;
  }
  const { data, error } = await db.rpc("project100_member_funding_total", { p_member: memberId, p_group: groupId });
  if (error || !Number.isSafeInteger(data?.NGN) || !Number.isSafeInteger(data?.USD)) {
    console.error("[project100-impact] Could not load the member’s contribution total.");
    return null;
  }
  return { NGN: data.NGN, USD: data.USD };
}

export async function loadImpactReportGoals(db: ImpactDB): Promise<ImpactReportGoals | null> {
  const { data, error } = await db.from("project100_community_goals")
    .select("group_id,children,target_minor,currency")
    .overrideTypes<{
      group_id: string;
      children: number;
      target_minor: number;
      currency: ImpactCurrency;
    }[], { merge: false }>();
  if (error) {
    console.error("[project100-impact] Community goals unavailable for the impact report.");
    return null;
  }
  return Object.fromEntries(data.map(goal => [goal.group_id, {
    children: goal.children,
    targetMinor: goal.target_minor,
    currency: goal.currency,
  }]));
}

export async function joinImpact(
  db: ImpactDB,
  memberId: string,
  body: unknown,
  profileLocation = "",
) {
  const input = joinSchema.parse(body);
  const location = input.residenceCountry ?? profileLocation;
  const country = canonicalCountry(location) ?? (/\bnigeria\b/i.test(location) ? "Nigeria" : null);
  if (input.residenceCountry && !country)
    throw new ImpactError("Choose a valid country of residence.");

  const { data: group, error } = await db
    .from("project100_support_groups")
    .select("id,active,country,state")
    .eq("id", input.groupId)
    .maybeSingle();
  checkDB(error);
  if (!group || !isImpactDestination(group))
    throw new ImpactError("This group is not accepting new members.", 409);

  const state = country === "Nigeria"
    ? matchNigeriaState(input.residenceState ?? profileLocation, "Nigeria")
    : null;
  const { error: insertError } = await db.from("project100_support_memberships").upsert(
    {
      member_id: memberId,
      group_id: group.id,
      residence_country: country ?? "Unspecified",
      residence_state: state,
    },
    { onConflict: "member_id", ignoreDuplicates: true },
  );
  checkDB(insertError);

  const { data: membership, error: membershipError } = await db
    .from("project100_support_memberships")
    .select("group_id")
    .eq("member_id", memberId)
    .single();
  checkDB(membershipError);
  if (membership?.group_id !== group.id)
    throw new ImpactError("Your Project100 group is already confirmed and cannot be changed.", 409);
  return { groupId: group.id };
}

async function allRows<T>(
  db: ImpactDB,
  table: string,
  select: string,
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db
      .from(table)
      .select(select)
      .order(table === "project100_support_memberships" ? "member_id" : "id")
      .range(offset, offset + 999);
    checkDB(error);
    const page = (data ?? []) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}
export async function groupImpactMembers(db: ImpactDB, actor: string) {
  type Application = {
    member_id: string;
    full_name: string | null;
    country: string | null;
    location: string | null;
    status: string;
    consent: boolean;
  };
  const [applications, memberships, groups, profiles] = await Promise.all([
    allRows<Application>(
      db,
      "project100_applications",
      "id,member_id,full_name,country,location,status,consent",
    ),
    allRows<{ member_id: string; group_id: string }>(
      db,
      "project100_support_memberships",
      "member_id,group_id",
    ),
    allRows<{
      id: string;
      country: string;
      state: string | null;
      active: boolean;
    }>(db, "project100_support_groups", "id,country,state,active"),
    allRows<{
      id: string;
      full_name: string | null;
      location: string | null;
      membership_status: string;
    }>(db, "profiles", "id,full_name,location,membership_status"),
  ]);
  const approved = new Set(
    profiles.filter((p) => p.membership_status === "approved").map((p) => p.id),
  );
  const candidates = applications.filter((a) => approved.has(a.member_id));
  const plan = planImpactGroups(
    candidates,
    memberships,
    groups.filter((g) => g.active),
  );
  let assigned = 0;
  for (let offset = 0; offset < plan.assignments.length; offset += 250) {
    const rows = plan.assignments
      .slice(offset, offset + 250)
      .map((assignment) => ({
        member_id: assignment.memberId,
        group_id: assignment.groupId,
        residence_country: "Nigeria",
        residence_state: groups.find((g) => g.id === assignment.groupId)!.state,
      }));
    const { data, error } = await db
      .from("project100_support_memberships")
      .upsert(rows, { onConflict: "member_id", ignoreDuplicates: true })
      .select("member_id");
    checkDB(error);
    assigned += data?.length ?? 0;
  }
  const names = new Map(profiles.map((p) => [p.id, p.full_name ?? "Member"]));
  const joined = new Set(memberships.map((m) => m.member_id));
  const hasApplication = new Set(applications.map((a) => a.member_id));
  const awaitingParticipation = profiles
    .filter(
      (p) =>
        approved.has(p.id) && !joined.has(p.id) && !hasApplication.has(p.id),
    )
    .map((p) => ({
      memberId: p.id,
      reason: "Join Project100 to confirm your group",
    }));
  const report = {
    assigned,
    alreadyJoined: profiles.filter(
      (p) => approved.has(p.id) && joined.has(p.id),
    ).length,
    unresolved: [...plan.unresolved, ...awaitingParticipation].map((row) => ({
      ...row,
      name: names.get(row.memberId),
    })),
  };
  const result = await db
    .from("project100_support_grouping_log")
    .insert({ created_by: actor, report });
  checkDB(result.error);
  return report;
}
export async function createImpactProject(
  db: ImpactDB,
  actor: string,
  body: unknown,
) {
  const input = projectSchema.parse(body);
  const values = {
    title: input.title,
    description: input.description,
    plan: input.plan,
    target_minor: input.targetMinor,
    currency: input.currency,
    status: input.status,
  };
  if (input.projectId) {
    const { data, error } = await db
      .from("project100_support_projects")
      .update(values)
      .eq("id", input.projectId)
      .eq("group_id", input.groupId)
      .select("id");
    checkDB(error);
    if (!data?.length)
      throw new ImpactError("Project not found in this group.", 404);
  } else {
    const { error } = await db
      .from("project100_support_projects")
      .insert({ ...values, group_id: input.groupId, created_by: actor });
    checkDB(error);
  }
}
export async function impactCountryRanking(db: ImpactDB) {
  const year = new Date().getUTCFullYear();
  const records = await allRows<{
    country: string | null;
    year: number | string | null;
  }>(db, "awardees", "id,country,year");
  return {
    year,
    records: records.length,
    countries: rankImpactCountries(records, year),
  };
}
export async function configureImpactCountries(
  db: ImpactDB,
  actor: string,
  raw: unknown,
) {
  const { countries } = z
    .object({ countries: z.array(z.string()).length(6) })
    .strict()
    .parse(raw);
  if (
    new Set(countries).size !== 6 ||
    countries.some(
      (c) => c === "Nigeria" || !AFRICAN_APPLICANT_COUNTRIES.includes(c),
    )
  )
    throw new ImpactError(
      "Choose six different African countries outside Nigeria.",
    );
  const { error } = await db.rpc("configure_project100_countries", {
    p_countries: countries,
  });
  checkDB(error);
  const logged = await db
    .from("project100_support_grouping_log")
    .insert({ created_by: actor, report: { countryDestinations: countries } });
  checkDB(logged.error);
}
export async function recordImpactSpending(
  db: ImpactDB,
  actor: string,
  body: unknown,
) {
  const input = spendingSchema.parse(body);
  const { data, error } = await db.rpc("record_project100_spending", {
    p_actor: actor,
    p_input: input,
  });
  checkDB(error);
  return data;
}
export async function assertCanPostImpact(
  db: ImpactDB,
  memberId: string,
  groupId: string,
  admin = false,
) {
  z.guid().parse(groupId);
  if (admin) return;
  const { data, error } = await db
    .from("project100_support_memberships")
    .select("group_id")
    .eq("member_id", memberId)
    .eq("group_id", groupId)
    .maybeSingle();
  checkDB(error);
  if (!data)
    throw new ImpactError("Join this group before sharing an update.", 403);
}
export async function publishImpactUpdate(
  db: ImpactDB,
  memberId: string,
  author: string,
  form: FormData,
  admin = false,
) {
  const { groupId, caption, journeyPhoto } = readImpactUpdateDraft(form);
  await assertCanPostImpact(db, memberId, groupId, admin);
  const image = await readImpactPhoto(form.get("file")).catch((error: unknown) => {
    if (error instanceof ImpactPhotoError) throw new ImpactError(error.message);
    throw error;
  });
  if (journeyPhoto && !image) throw new ImpactError("Choose a photo to upload.");
  let imagePath: string | null = null;
  if (image) {
    imagePath = `groups/${groupId}/${memberId}/${randomUUID()}.webp`;
    await uploadMedia({
      bucket: "project100-images",
      path: imagePath,
      body: image,
      contentType: "image/webp",
      upsert: false,
    });
  }
  const { error } = await db.from("project100_support_updates").insert({
    group_id: groupId,
    author_id: memberId,
    author_name: author,
    caption,
    image_path: imagePath,
    ...(form.get("publicStoryPermission") === "confirmed" ? { public_story: true } : journeyPhoto ? { members_only: true } : {}),
  });
  if (error && imagePath) {
    try {
      await deleteMedia("project100-images", imagePath);
    } catch {
      console.error("[project100-impact] Private upload needs cleanup", {
        path: imagePath,
      });
    }
  }
  checkDB(error);
}
export async function deleteImpactUpdate(
  db: ImpactDB,
  memberId: string,
  updateId: string,
  admin = false,
) {
  z.guid().parse(updateId);
  let lookup = db
    .from("project100_support_updates")
    .select("id,image_path")
    .eq("id", updateId);
  if (!admin) lookup = lookup.eq("author_id", memberId);
  const existing = await lookup.maybeSingle();
  checkDB(existing.error);
  if (!existing.data)
    throw new ImpactError("Update not found or you cannot remove it.", 404);
  if (existing.data.image_path)
    await deleteMedia("project100-images", existing.data.image_path);
  let query = db.from("project100_support_updates").delete().eq("id", updateId);
  if (!admin) query = query.eq("author_id", memberId);
  const { data, error } = await query.select("id");
  checkDB(error);
  if (!data?.length)
    throw new ImpactError("Update not found or you cannot remove it.", 404);
}

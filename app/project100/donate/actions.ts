"use server";

import { cookies } from "next/headers";
import { getServerSession } from "@/lib/auth-server";
import { project100GuestCookie, project100JoinPath } from "@/lib/project100/guest-access";
import { redirect } from "next/navigation";
import { donationDraftSchema } from "@/lib/project100/donation-draft";
import { saveDonationDraft } from "@/lib/project100/donation-draft-server";
import { project100Path } from "@/lib/project100/impact/navigation";

export async function prepareDonation(_previous: string, form: FormData) {
  const parsed = donationDraftSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return parsed.error.issues[0].message;
  await saveDonationDraft(parsed.data);
  const destination = project100Path + "/give";
  if (!(await cookies()).has(project100GuestCookie) && !(await getServerSession())) {
    redirect(project100JoinPath + "?next=" + encodeURIComponent(destination));
  }
  redirect(destination);
}

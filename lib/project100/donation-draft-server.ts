import "server-only";
import { cookies } from "next/headers";
import { donationDraftSchema, type DonationDraft } from "./donation-draft";

const key = "project100-donation-draft";

export async function saveDonationDraft(draft: DonationDraft) {
  (await cookies()).set(key, Buffer.from(JSON.stringify(draft)).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 1800, path: "/",
  });
}

export async function readDonationDraft() {
  const value = (await cookies()).get(key)?.value;
  if (!value) return null;
  try {
    return donationDraftSchema.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
  } catch { return null; }
}

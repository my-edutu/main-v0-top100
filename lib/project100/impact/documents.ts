import path from "node:path";
import sharp, { type OverlayOptions } from "sharp";
import { pagePdf } from "@/lib/documents/image-page-pdf";
import { impactMoney } from "./types";
import { journeyRecordHref, type JourneyEntry, type RecordDocument } from "./records";

export const privateRecordHeaders = { "Cache-Control": "private, no-store" };

export async function impactDocumentResponse({
  kind, entry, name, groupName, origin, preview = false,
}: {
  kind: RecordDocument;
  entry: JourneyEntry;
  name: string;
  groupName: string;
  origin: string;
  preview?: boolean;
}) {
  const { id, group_id } = entry.record;
  const receipt = kind === "receipt";
  const date = entry.source === "contribution" ? entry.record.paid_at : entry.record.reviewed_at;
  if (!date) throw new Error("Impact documents require a confirmed date.");
  const artwork = Buffer.from(`<svg width="989" height="1400" xmlns="http://www.w3.org/2000/svg">
    <rect width="989" height="1400" fill="#fffdf7"/>
    <rect x="40" y="40" width="909" height="1320" rx="12" fill="none" stroke="#e9ddc7" stroke-width="2"/>
    <path d="M88 194H901M88 1115H901" stroke="#e9ddc7" stroke-width="2"/>
    <circle cx="849" cy="126" r="39" fill="#ffde48"/>
    <path d="M830 128l12 12 25-28" fill="none" stroke="#40301a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`);
  const layers: OverlayOptions[] = [];
  let top = 109;
  async function line(value: string, size: number, gap: number, bold = false, color = "#28221b") {
    const escaped = value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const { data, info } = await sharp({ text: {
      text: `<span foreground="${color}">${escaped}</span>`,
      fontfile: path.join(process.cwd(), "node_modules/geist/dist/fonts/geist-sans/Geist-Variable.ttf"),
      font: `Geist ${bold ? "bold " : ""}${size}`, width: 813, wrap: "word-char", rgba: true, spacing: 4,
    } }).png().toBuffer({ resolveWithObject: true });
    layers.push({ input: data, left: 88, top });
    top += info.height + gap;
  }
  await line("Project100 Scholarship", 27, 0, true);
  top = 252;
  if (preview) await line("Local preview · Sample document", 19, 36, true, "#8b4523");
  const title = entry.source === "candidate" ? "Certificate of Service"
    : receipt ? "Contribution receipt" : "Certificate of contribution";
  await line(title, 54, 47, true);
  await line(receipt ? "Received from" : "Presented to", 23, 13);
  await line(name.replace(/\s+/g, " ").slice(0, 140), 40, 39, true);
  const action = entry.source === "contribution"
    ? `Confirmed contribution of ${impactMoney(entry.record.amount_minor, entry.record.currency)}`
    : "School support delivery verified by Project100";
  await line(action, 26, 19, true);
  await line(groupName.slice(0, 120), 24, 21);
  await line(new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "Africa/Lagos" }).format(new Date(date)), 22, 20);
  top = 1160;
  await line("Impact record reference", 18, 10, true);
  await line(id, 19, 20);
  await line("Open the verified record in your Impact journey", 21, 0, true, "#8b4523");

  const url = new URL(journeyRecordHref(group_id, entry.source, id), origin);
  const jpeg = await sharp(artwork).composite(layers).removeAlpha().jpeg({ quality: 93 }).toBuffer();
  const pdf = pagePdf(jpeg, { url, rect: [50, 65, 445, 110] });
  return new Response(new Uint8Array(pdf), { headers: {
    ...privateRecordHeaders,
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="project100-${kind}-${id}.pdf"`,
    "X-Content-Type-Options": "nosniff",
  } });
}

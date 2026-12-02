"use client";

import Link from "next/link";
import { ArrowRight, Download } from "lucide-react";
import { useEffect, useRef } from "react";
import { documentAvailable, documentHref, type JourneyEntry } from "@/lib/project100/impact/records";
import { useProject100Locale } from "./language";
import "./contribution-receipt.css";

export function ContributionSuccess({ receiptHref, preview = false }: {
  receiptHref?: string;
  preview?: boolean;
}) {
  const { t } = useProject100Locale();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  return (
    <section className="p100-contribution-success" aria-labelledby="p100-contribution-success-title">
      <svg className="p100-success-mark" width="76" height="76" viewBox="0 0 76 76" fill="none" aria-hidden="true">
        <circle cx="38" cy="38" r="37" fill="#d3ead7" />
        <circle cx="38" cy="38" r="27" fill="#207342" />
        <path d="m26.5 38 7.7 7.7 15.3-15.4" pathLength="1" stroke="white" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <h2 id="p100-contribution-success-title" ref={heading} tabIndex={-1}>
        {t(preview ? "Contribution preview complete" : "Contribution confirmed")}
      </h2>
      <p>{t(preview ? "Your sample receipt is ready." : "Thank you for supporting Project100.")}</p>
      {receiptHref && <Link className="p100-primary" href={receiptHref}>{t("View my receipt")} <ArrowRight size={17} aria-hidden="true" /></Link>}
    </section>
  );
}

export function ContributionReceipt({ record, location, preview }: {
  record: Extract<JourneyEntry, { source: "contribution" }>["record"];
  location: string;
  preview?: boolean;
}) {
  const { t, money, language } = useProject100Locale();
  const entry = { source: "contribution", record } as const;
  if (!record.paid_at || !documentAvailable("receipt", entry)) return null;

  const paidOn = new Intl.DateTimeFormat(language === "fr" ? "fr" : "en-GB", {
    dateStyle: "long", timeZone: "Africa/Lagos",
  }).format(new Date(record.paid_at));

  return (
    <div className="p100-receipt">
      <article className="p100-receipt-paper" aria-labelledby="p100-receipt-title">
        <header>
          <h2 id="p100-receipt-title">{t("Project100 Scholarship")}</h2>
          <span className="p100-receipt-status" data-preview={Boolean(preview)}>
            {t(preview ? "Sample receipt" : "Paid")}
          </span>
        </header>
        <dl className="p100-receipt-details">
          <div className="p100-receipt-amount">
            <dt>{t("Amount paid")}</dt>
            <dd>{money(record.amount_minor, record.currency)}</dd>
          </div>
          <div><dt>{t("Community")}</dt><dd>{location}</dd></div>
          <div><dt>{t("Paid on")}</dt><dd><time dateTime={record.paid_at}>{paidOn}</time></dd></div>
          <div className="p100-receipt-reference"><dt>{t("Receipt reference")}</dt><dd>{record.id}</dd></div>
        </dl>
      </article>
      <div className="p100-receipt-actions">
        <a className="p100-primary" href={documentHref("receipt", "contribution", record.id)}>
          <Download size={17} aria-hidden="true" /> {t("Download receipt (PDF)")}
        </a>
      </div>
    </div>
  );
}

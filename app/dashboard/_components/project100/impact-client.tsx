"use client";
import { useProject100Locale } from "./language";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Target,
} from "lucide-react";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { getProject100GroupNavigation, project100Path as base, type Project100GroupDetail } from "@/lib/project100/impact/navigation";
import { journeyRecordHref, type RecordKey } from "@/lib/project100/impact/records";
import { clearImpactReservation } from "@/lib/project100/impact/client-reservation";
import { JoinForm } from "./join-form";
import { Project100Welcome } from "./welcome";
import { useProject100Welcome } from "./welcome-state";
import { memberImpactUrl, useMemberImpact, useProject100Reads } from "./impact-data";
import {
  impactRequest,
  LoadState,
} from "./shared";
import { Project100GroupWorkspace, type WorkspaceScreen } from "./group-workspace";
import { Project100ImpactJourney } from "./impact-journey";
import { Project100GroupNavigation } from "./group-navigation";
import { ContributionSuccess } from "./contribution-receipt";
import { Project100Page } from "./page-toolbar";
import "./impact.css";
import "./group-workspace.css";

export function Project100Impact({
  screen = "overview",
  groupId,
  contributionId, recordKey, showJoinWelcome, continueToGiving = false,
}: {
  screen?: "overview" | "groups" | "group" | "support" | "community" | "certificates" | Project100GroupDetail;
  groupId?: string;
  contributionId?: string;
  recordKey?: RecordKey;
  showJoinWelcome?: boolean;
  continueToGiving?: boolean;
}) {
  const { t } = useProject100Locale();
  const { member } = useDashboardMember();
  const router = useRouter();
  const pathname = usePathname();
  const reads = useProject100Reads();
  const { view, loading, error, reload } = useMemberImpact(groupId, screen === "plans" || screen === "support" || (screen === "journey" && !recordKey));
  const isWelcomeEntry = screen === "overview" && !contributionId;
  const welcome = useProject100Welcome(isWelcomeEntry);
  const group = view?.groups.find((g) => g.id === groupId);
  const confirmedGift = view?.contributions.find(gift => gift.id === contributionId && gift.status === "paid" && gift.paid_at);
  const joinedGroupId = view?.membership?.group_id;
  const groupPath = joinedGroupId ? `${base}/groups/${joinedGroupId}` : null;
  const personalGroupId = view?.canManageCommunity ? null : joinedGroupId;
  const viewingAnotherHome = screen === "group" && personalGroupId && groupId !== personalGroupId;
  const returningToGroup = Boolean(groupPath && (viewingAnotherHome || screen === "groups" || (isWelcomeEntry && welcome.completed === true)));

  useEffect(() => {
    if (!returningToGroup || !groupPath) return;
    void reads.load(memberImpactUrl(joinedGroupId));
    router.replace(continueToGiving ? groupPath + "/give" : groupPath);
  }, [continueToGiving, groupPath, joinedGroupId, reads, returningToGroup, router]);
  const workspaceScreen: WorkspaceScreen | null = screen === "overview" || screen === "groups" || screen === "certificates" ? null
    : screen === "group" ? "overview" : screen === "support" ? "contribute" : screen;

  if (workspaceScreen) {
    const navigation = view && !returningToGroup ? getProject100GroupNavigation(pathname, personalGroupId) : null;
    return (
      <>
        <section className="p100 p100-workspace" aria-label={t("Project100 group")}>
          <LoadState loading={returningToGroup || (loading && !view)} error={returningToGroup ? "" : error} retry={() => void reload()} />
          {view && !returningToGroup && (group ? (
            <Project100GroupWorkspace screen={workspaceScreen} group={group} view={view} memberId={member.id}
              reload={reload} recordKey={recordKey} homeGroupPath={navigation?.groupPath} showJoinWelcome={showJoinWelcome} />
          ) : (
            <section className="p100-empty" role="alert">
              <h1>{t("Group not found")}</h1>
              <Link href={groupPath ?? `${base}/groups`} className="p100-secondary">{groupPath ? t("Go to my community") : t("Explore impact groups")}</Link>
            </section>
          ))}
        </section>
        {navigation && <Project100GroupNavigation navigation={navigation} />}
      </>
    );
  }

  const loadState = <LoadState loading={(loading && !view) || returningToGroup} error={error} retry={() => void reload()} />;
  if (view && screen === "groups" && !joinedGroupId) {
    return <JoinForm groups={view.groups} continueToGiving={continueToGiving}>{loadState}</JoinForm>;
  }

  return (
    <Project100Page title={screen === "certificates" ? t("Project100 Scholarship Certificate of Service") : t("Project100 Scholarship")}>
      {loadState}
      {view && screen === "certificates" && <Project100ImpactJourney groupPath={groupPath ?? base} view={view} serviceOnly />}
      {isWelcomeEntry && view && welcome.completed !== true && (
        <>
          {welcome.completed === null ? (
            <LoadState loading={!welcome.error} error={welcome.error} retry={() => void welcome.load()} />
          ) : (
            <Project100Welcome error={welcome.error} saving={welcome.saving} onComplete={async findCommunity => {
              const saved = await welcome.complete();
              if (saved && findCommunity && !groupPath) router.replace(`${base}/groups`);
            }} />
          )}
        </>
      )}
      {isWelcomeEntry && view && welcome.completed === true && !joinedGroupId && (
        <section className="p100-panel p100-choice">
          <h2>{t("From street to school")}</h2>
          <p className="p100-muted">{t("Help children who are out of school get back to class, starting in your community.")}</p>
          <p className="flex items-center gap-2"><Target size={20} aria-hidden="true" /><strong>{t("Our target this year is 1,000 children.")}</strong></p>
          <Link className="p100-primary" href={`${base}/groups`}>
            {t("Find my community")} <ArrowRight size={18} aria-hidden="true" />
          </Link>
        </section>
      )}
      {screen === "overview" && contributionId && (
        <>
          <PaymentReturn key={contributionId} id={contributionId} reload={reload} confirmedGroupId={confirmedGift?.group_id} preview={view?.checkoutPreview} />
          {groupPath && <Link className="p100-secondary" href={groupPath}>{t("Go to my impact group")} <ArrowRight size={18} aria-hidden="true" /></Link>}
        </>
      )}
    </Project100Page>
  );
}
function PaymentReturn({
  id,
  reload,
  confirmedGroupId,
  preview,
}: {
  id: string;
  reload: () => Promise<void>;
  confirmedGroupId?: string;
  preview?: boolean;
}) {
  const { t } = useProject100Locale();
  const [attempt, setAttempt] = useState(0);
  const [paymentGroupId, setPaymentGroupId] = useState<string>();
  const [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    impactRequest("/api/member/project100/impact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reconcile",
        input: { contributionId: id },
      }),
    })
      .then(async (body) => {
        if (!active) return;
        setStatus(body.status);
        if (body.status === "paid" || body.status === "expired") {
          const groupId = typeof body.groupId === "string" ? body.groupId : undefined;
          setPaymentGroupId(groupId);
          const reservationGroup = groupId ?? new URLSearchParams(window.location.search).get("group");
          if (reservationGroup) {
            try {
              clearImpactReservation(sessionStorage, reservationGroup, id);
            } catch {
              /* Confirmation remains valid when browser storage is unavailable. */
            }
          }
        }
        await reload();
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Confirmation is temporarily unavailable.",
          );
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, id, reload]);

  const receiptGroup = paymentGroupId ?? confirmedGroupId;
  if (status === "paid" || (confirmedGroupId && error && status !== "needs_review")) {
    return <ContributionSuccess preview={preview}
      receiptHref={receiptGroup ? journeyRecordHref(receiptGroup, "contribution", id) : undefined} />;
  }

  if (status === "expired") {
    return <section className="p100-payment-return" role="status">
      <h2>{t("This checkout has expired.")}</h2>
      <p>{t("No payment was confirmed for this checkout.")}</p>
      <Link className="p100-primary" href={paymentGroupId ? `${base}/groups/${paymentGroupId}/give` : base}>{t("Start a new contribution")}</Link>
    </section>;
  }

  return (
    <section className="p100-payment-return" role="status">
      <h2>
        {status === "needs_review" ? t("The team is reviewing this contribution.") : t("Let’s confirm your contribution.")}
      </h2>
      <p>
        {status === "needs_review"
          ? t("This amount is excluded from available support while the payment is reviewed.")
          : t("We’ll check the payment before adding it to your community’s total.")}
      </p>
      {error && (
        <p className="p100-error" role="alert">
          {t(error)}
        </p>
      )}
      {status !== "needs_review" && (
        <button
          onClick={() => {
            setBusy(true);
            setError("");
            setAttempt(value => value + 1);
          }}
          className="p100-secondary"
          disabled={busy}
        >
          {busy ? t("Checking payment…") : t("Check payment status")}
        </button>
      )}
    </section>
  );
}

"use client";
import { useProject100Locale } from "./language";
import { useState } from "react";
import Image from "@/components/safe-image";
import { Camera, CheckCircle2, Trash2 } from "lucide-react";
import type { ImpactGroup, ImpactView } from "@/lib/project100/impact/types";
import { impactRequest } from "./shared";
import { UpdateComposer } from "./update-composer";

type GroupPanel = "plan" | "projects" | "deliveries" | "supporters" | "updates";

export function GroupContent({
  view,
  group,
  memberId,
  admin = false,
  panel,
  reload,
}: {
  view: ImpactView;
  group: ImpactGroup;
  memberId?: string;
  admin?: boolean;
  panel?: GroupPanel;
  reload: () => Promise<void>;
}) {
  const { t, money, date } = useProject100Locale();
  const [selected, setSelected] = useState("plan");
  const tab = panel ?? selected;
  const tabs = [
    { id: "plan", label: t("The plan") },
    { id: "supporters", label: t("Our supporters") },
    { id: "updates", label: t("Impact journal") },
  ];
  return (
    <div>
      {!panel && <div className="p100-tabs" role="tablist" aria-label={t("Explore your group")}>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`p100-tab-${t.id}`}
            aria-controls={`p100-panel-${t.id}`}
            aria-selected={tab === t.id}
            tabIndex={tab === t.id ? 0 : -1}
            onKeyDown={(event) => {
              if (
                ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
              ) {
                event.preventDefault();
                const index = tabs.findIndex((t) => t.id === tab);
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? tabs.length - 1
                      : (index +
                          (event.key === "ArrowRight" ? 1 : -1) +
                          tabs.length) %
                        tabs.length;
                setSelected(tabs[next].id);
                document.getElementById(`p100-tab-${tabs[next].id}`)?.focus();
              }
            }}
            onClick={() => setSelected(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>}
      <section
        role={panel ? undefined : "tabpanel"}
        id={`p100-panel-${tab}`}
        aria-labelledby={panel ? undefined : `p100-tab-${tab}`}
        className="p100-tab-content"
        tabIndex={panel ? undefined : 0}
      >
        {(tab === "plan" || tab === "projects") && (
          <>
            {!panel && <div className="p100-section-intro">
              <div>
                <span className="p100-kicker">
                  {t("From a shared goal to a local difference")}
                </span>
                <h2>{t("What we’re working towards")}</h2>
              </div>
              <p className="p100-muted">
                {t("Plans show what’s needed. The delivery record shows what your community has made possible.")}
              </p>
            </div>}
            {!view.projects.length ? (
              <div className="p100-empty">
                <p>{t("No local plans have been published yet.")}</p>
              </div>
            ) : (
              view.projects.map((project) => (
                <article key={project.id} className="p100-project">
                  <div className="p100-project-heading">
                    <span className={`p100-status ${project.status}`}>
                      {t(project.status)}
                    </span>
                    <span className="p100-muted">
                      {t("Budget ·")}{" "}
                      {money(project.target_minor, project.currency)}
                    </span>
                  </div>
                  <h3>{project.title}</h3>
                  <p>{project.description}</p>
                  <details>
                    <summary>{t("See the plan and budget breakdown")}</summary>
                    <p className="p100-whitespace">{project.plan}</p>
                  </details>
                </article>
              ))
            )}
          </>
        )}
        {(tab === "plan" || tab === "deliveries") && (
          <>
            <div className="p100-section-intro">
              <div>
                <h3>{t("Delivery record")}</h3>
              </div>
            </div>
            {!view.spending.length ? (
              <p className="p100-empty-line">
                {t("No deliveries have been recorded yet.")}
              </p>
            ) : (
              <ul className="p100-delivery-list">
                {view.spending.map((s) => (
                  <li key={s.id}>
                    {admin && <CheckCircle2 size={19} aria-hidden="true" />}
                    <div>
                      <h3>{s.description}</h3>
                      <p>
                        {money(s.amount_minor, s.currency)} ·{" "}
                        {date(s.created_at)}
                      </p>
                      {admin && s.evidence && <p>{t("Evidence:")} {s.evidence}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {tab === "supporters" && (
          <>
            {!panel && <div className="p100-section-intro">
              <div>
                <span className="p100-kicker">
                  {t("Different people. One shared purpose.")}
                </span>
                <h2>{t("The people behind the progress")}</h2>
              </div>
              <p className="p100-muted">
                {t("Latest 100 confirmed contributions. Organisation support is credited to the organisation; anonymous choices are respected.")}
              </p>
            </div>}
            {!view.supporters.length ? (
              <div className="p100-empty">
                <p>{t("No confirmed contributions yet.")}</p>
              </div>
            ) : (
              <ul className="p100-supporter-list">
                {view.supporters.map((s) => (
                  <li key={s.id}>
                    <span className="p100-initial" aria-hidden="true">
                      {s.display_name.charAt(0)}
                    </span>
                    <div>
                      <h3>{s.display_name === "Anonymous supporter" ? t("Anonymous supporter") : s.display_name}</h3>
                      <p>
                        {t("Supported {location}", { location: t(group.state ?? group.country) })} ·{" "}
                        {date(s.paid_at)}
                      </p>
                    </div>
                    <strong>{money(s.amount_minor, s.currency)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        {tab === "updates" && (
          <>
            {!panel && <div className="p100-section-intro">
              <div>
                <span className="p100-kicker">
                  <Camera size={15} />
                  {t("Small moments. Lasting impact.")}
                </span>
                <h2>{t("A journal we build together")}</h2>
              </div>
              <p className="p100-muted">
                {t("Updates from the Project100 team and your group. Share school visits, progress and the moments that matter.")}
              </p>
            </div>}
            {!panel && (admin || view.membership?.group_id === group.id) && (
              <UpdateComposer groupId={group.id} admin={admin} onSaved={reload} />
            )}
            {!view.updates.length ? (
              <div className="p100-empty">
                <p>{t("No impact updates yet.")}</p>
              </div>
            ) : (
              <div className="p100-journal">
                {view.updates.map((u) => (
                  <article key={u.id} className="p100-journal-entry">
                    {u.image_url && (
                      <Image
                        unoptimized
                        src={u.image_url}
                        alt={u.caption.slice(0, 160)}
                        loading="lazy"
                        width={800}
                        height={600}
                      />
                    )}
                    <div>
                      {u.image_unavailable && (
                        <p className="p100-fine">
                          {t("This photo is temporarily unavailable.")}
                        </p>
                      )}
                      <div className="p100-entry-meta">
                        <span>
                          {u.author_name} · {date(u.created_at)}
                        </span>
                        {(admin || u.author_id === memberId) && (
                          <DeleteUpdate
                            id={u.id}
                            admin={admin}
                            reload={reload}
                          />
                        )}
                      </div>
                      <p className="p100-whitespace">{u.caption}</p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
function DeleteUpdate({
  id,
  admin,
  reload,
}: {
  id: string;
  admin: boolean;
  reload: () => Promise<void>;
}) {
  const { t } = useProject100Locale();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [confirm, setConfirm] = useState(false);
  async function remove() {
    setBusy(true);
    setError("");
    try {
      await impactRequest(
        admin
          ? "/api/admin/project100/impact"
          : `/api/member/project100/impact/updates?id=${id}`,
        admin
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "deleteUpdate", input: { id } }),
            }
          : { method: "DELETE" },
      );
      await reload();
    } catch {
      setError("Could not remove this update.");
      setBusy(false);
    }
  }
  return (
    <div>
      {confirm ? (
        <div className="p100-actions">
          <button
            className="p100-text-button"
            onClick={() => setConfirm(false)}
            disabled={busy}
          >
            {t("Keep")}
          </button>
          <button
            className="p100-text-button"
            onClick={() => void remove()}
            disabled={busy}
          >
            {busy ? t("Removing…") : t("Remove update")}
          </button>
        </div>
      ) : (
        <button
          className={admin ? "p100-icon-button" : "p100-text-button"}
          aria-label={t("Remove update")}
          onClick={() => setConfirm(true)}
        >
          {admin ? <Trash2 size={16} aria-hidden="true" /> : t("Remove")}
        </button>
      )}
      {error && (
        <p role="alert" className="p100-error">
          {t(error)}
        </p>
      )}
    </div>
  );
}

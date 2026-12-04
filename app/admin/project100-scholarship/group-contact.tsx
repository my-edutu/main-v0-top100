"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  impactRequest,
  LoadState,
} from "@/app/dashboard/_components/project100/shared";
import { Project100AnnouncementComposer } from "@/app/dashboard/_components/project100/community-announcement";
import { project100Path } from "@/lib/project100/impact/navigation";

export function GroupContact({
  groupId,
  name,
  active,
}: {
  groupId: string;
  name: string;
  active: boolean;
}) {
  const [saved, setSaved] = useState<string | null>(null),
    [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0),
    [compose, setCompose] = useState(false);
  const endpoint = "/api/admin/project100/impact/group-profile";
  useEffect(() => {
    const controller = new AbortController();
    impactRequest(endpoint + "?group=" + groupId, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setSaved(data.url);
          setUrl(data.url);
          setError("");
        }
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [groupId, attempt]);
  if (saved === null)
    return (
      <LoadState
        loading={!error}
        error={error}
        retry={() => {
          setError("");
          setAttempt((n) => n + 1);
        }}
      />
    );
  return (
    <>
      <form
        className="p100-panel p100-admin-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            await impactRequest(endpoint, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "contact",
                groupId,
                url: url.trim(),
              }),
            });
            setUrl(url.trim());
            setSaved(url.trim());
            setCompose(false);
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : "Could not save the link.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Community WhatsApp group</h2>
        <label>
          WhatsApp invite link
          <input
            type="url"
            placeholder="https://chat.whatsapp.com/…"
            value={url}
            maxLength={140}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <p className="p100-fine">
          Create the group in WhatsApp and paste its invite link here. Community
          members can open it from their group page.
        </p>
        <div className="p100-actions">
          <button className="p100-primary" disabled={busy || url === saved}>
            {busy ? "Saving…" : "Save invite link"}
          </button>
          {active && saved && (
            <button
              type="button"
              className="p100-secondary"
              onClick={() => setCompose(!compose)}
            >
              {compose ? "Close invitation" : "Invite community participants"}
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </form>
      {compose && saved && (
        <Project100AnnouncementComposer
          groupId={groupId}
          initialSubject={"Join the " + name + " WhatsApp group"}
          initialMessage={
            "Join our community WhatsApp group to coordinate school fees, books and local sponsorships.\n\n" +
            saved +
            "\n\nPlease keep children’s personal information out of the chat."
          }
        />
      )}
      <section className="p100-panel space-y-3">
        <h2>Sponsorship and donations</h2>
        <p>
          Ask a family or school what one learner needs. Use the private
          candidate referral for names and consent. Pay school fees or fund
          books through the community, then record what was delivered.
        </p>
        {active && (
          <Link
            className="p100-primary"
            href={project100Path + "/groups/" + groupId + "/give"}
          >
            Donate to this community
          </Link>
        )}
      </section>
    </>
  );
}

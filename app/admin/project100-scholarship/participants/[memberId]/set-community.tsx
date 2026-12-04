"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { impactRequest } from "@/app/dashboard/_components/project100/shared";
import { Button } from "@/components/ui/button";

export function AssignCommunity({
  memberId,
  previous,
  groups,
}: {
  memberId: string;
  previous: string | null;
  groups: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [id, setId] = useState(previous ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="admin-panel grid gap-3 p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        setError("");
        try {
          await impactRequest("/api/admin/project100/impact/group-profile", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "assign",
              memberId,
              previous,
              groupId: id,
            }),
          });
          router.refresh();
        } catch (cause) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not assign community.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="grid gap-1">
        Assign community
        <select
          value={id}
          onChange={(e) => setId(e.target.value)}
          required
          className="border px-3"
        >
          <option value="">Choose a community</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      {id && id !== previous && (
        <p className="text-sm">
          The participant will receive a community welcome email. Previous
          donations stay with the community they supported.
          {previous &&
            " Moving groups also resets their community ballot and shared impact profile."}
        </p>
      )}
      <Button
        className="justify-self-start"
        disabled={busy || !id || id === previous}
      >
        {busy ? "Saving…" : "Save community"}
      </Button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

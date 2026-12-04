"use client";

import { useCallback, useEffect, useState } from "react";
import { CommunityGoalForm } from "@/app/dashboard/_components/project100/community-goal-form";
import { impactRequest, LoadState } from "@/app/dashboard/_components/project100/shared";
import type { CommunityGoal } from "@/lib/project100/impact/community";
import { impactMoney } from "@/lib/project100/impact/types";

const endpoint = "/api/admin/project100/impact/goal";

export function CommunityGoalEditor({ groupId }: { groupId: string }) {
  const [goal, setGoal] = useState<CommunityGoal | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback((signal?: AbortSignal) =>
    impactRequest(`${endpoint}?group=${encodeURIComponent(groupId)}`, { signal })
      .then((result: { goal: CommunityGoal | null }) => {
        if (!signal?.aborted) {
          setGoal(result.goal);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Could not load the community goal.");
      }), [groupId]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <section className="p100-panel p100-choice mb-5" aria-labelledby="p100-admin-goal">
      <h2 id="p100-admin-goal">Team sponsorship goal</h2>
      <LoadState loading={goal === undefined && !error} error={error} retry={() => void load()} />
      {goal === null && <p className="p100-muted">This team has yet to set its sponsorship and fundraising goals.</p>}
      {goal && (
        <>
          <p>{goal.children} {goal.children === 1 ? "child" : "children"} planned for sponsorship at {impactMoney(goal.costMinor, goal.currency)} per child</p>
          <p>Funding target {impactMoney(goal.targetMinor, goal.currency)}</p>
          {editing ? (
            <CommunityGoalForm key={goal.revision} goal={goal} currency={goal.currency} busy={saving}
              onCancel={() => setEditing(false)} onSave={async input => {
                if (saving) return;
                setSaving(true);
                setError("");
                setSaved(false);
                try {
                  await impactRequest(endpoint, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ groupId, goal: input }),
                  });
                  setEditing(false);
                  await load();
                  setSaved(true);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : "Could not save the correction.");
                } finally {
                  setSaving(false);
                }
              }} />
          ) : (
            <button type="button" className="p100-secondary justify-self-start" onClick={() => {
              setSaved(false);
              setEditing(true);
            }}>Correct saved goal</button>
          )}
        </>
      )}
      {saved && <p className="p100-success" role="status">Goal correction saved.</p>}
    </section>
  );
}

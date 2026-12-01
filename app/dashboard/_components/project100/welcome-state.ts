"use client";

import { useCallback, useEffect, useState } from "react";
import { communityEndpoint, impactRequest, saveCommunityAction } from "./shared";

export function useProject100Welcome(enabled: boolean) {
  const [completed, setCompleted] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback((signal?: AbortSignal) => {
    return impactRequest(communityEndpoint, { signal })
      .then(result => {
        if (!signal?.aborted) {
          setCompleted(result.completed === true);
          setError("");
        }
      })
      .catch((cause: unknown) => {
        if (!signal?.aborted) setError(cause instanceof Error ? cause.message : "Your welcome could not load.");
      });
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [enabled, load]);

  async function complete() {
    if (saving) return false;
    setSaving(true);
    setError("");
    try {
      await saveCommunityAction({ action: "complete-welcome" });
      setCompleted(true);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Your welcome progress could not be saved.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { completed, error, saving, load, complete };
}

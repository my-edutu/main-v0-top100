"use client";

import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createProject100ReadCache, pendingProject100Read } from "@/lib/project100/impact/read-cache";
import { project100MemberImpactEndpoint } from "@/lib/project100/guest-access";
import type { ImpactView } from "@/lib/project100/impact/types";
import { useDashboardMember } from "../../_providers/dashboard-member";
import { impactRequest } from "./shared";

export const memberImpactEndpoint = project100MemberImpactEndpoint;
const ImpactReadsContext = createContext<ReturnType<typeof createProject100ReadCache> | null>(null);

function ImpactReadProvider({ children }: { children: ReactNode }) {
  const [reads] = useState(() => createProject100ReadCache(impactRequest));
  return <ImpactReadsContext.Provider value={reads}>{children}</ImpactReadsContext.Provider>;
}

export function Project100DataProvider({ children }: { children: ReactNode }) {
  const { member } = useDashboardMember();
  return <ImpactReadProvider key={`${member.id}:${member.status}`}>{children}</ImpactReadProvider>;
}

export function useProject100Reads() {
  const reads = useContext(ImpactReadsContext);
  if (!reads) throw new Error("Project100 reads require the Project100 layout.");
  return reads;
}

export function memberImpactUrl(groupId?: string, report = false) {
  const params = new URLSearchParams();
  if (groupId) params.set("group", groupId);
  if (report) params.set("report", "1");
  return params.size ? `${memberImpactEndpoint}?${params}` : memberImpactEndpoint;
}

export function isMemberImpactRead(url: string) {
  return url === memberImpactEndpoint || url.startsWith(`${memberImpactEndpoint}?`);
}

function getPendingSnapshot() {
  return pendingProject100Read;
}

export function useProject100Read<T>(url: string) {
  const reads = useProject100Reads();
  const getSnapshot = useCallback(() => reads.getSnapshot(url), [reads, url]);
  const snapshot = useSyncExternalStore(reads.subscribe, getSnapshot, getPendingSnapshot);
  useEffect(() => { void reads.load(url); }, [reads, url]);
  const reload = useCallback(() => reads.load(url, true), [reads, url]);
  return { data: snapshot.data as T | null, error: snapshot.error, loading: snapshot.loading, reload };
}

export function useMemberImpact(groupId?: string, report = false) {
  const reads = useProject100Reads();
  const url = memberImpactUrl(groupId, report);
  const { data: view, error, loading, reload } = useProject100Read<ImpactView>(url);
  const refresh = useCallback(() => {
    reads.invalidate(key => key !== url && isMemberImpactRead(key));
    return reload();
  }, [reads, reload, url]);
  return { view, error, loading, reload: refresh };
}

"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { DonationDraft } from "@/lib/project100/donation-draft";

const Draft = createContext<DonationDraft | null>(null);
export const useDonationDraft = () => useContext(Draft);

export function DonationDraftProvider({ value, children }: { value: DonationDraft | null; children: ReactNode }) {
  return <Draft.Provider value={value}>{children}</Draft.Provider>;
}

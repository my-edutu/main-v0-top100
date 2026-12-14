"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useProject100Locale } from "./language";

export function CommunityOutreach({
  memberId,
  groupId,
  groupPath,
  groupName,
}: {
  memberId: string;
  groupId: string;
  groupPath: string;
  groupName: string;
}) {
  const { t } = useProject100Locale();
  const [open, setOpen] = useState(false);
  const key = "project100:invite-reminder:" + memberId + ":" + groupId;
  useEffect(() => {
    try {
      const next = Number(localStorage.getItem(key) ?? 0);
      if (next > Date.now()) return;
      const timer = window.setTimeout(() => {
        try {
          localStorage.setItem(key, String(Date.now() + 14 * 86400000));
          setOpen(true);
        } catch {
          /* Reading the group still works with storage disabled. */
        }
      }, 1500);
      return () => window.clearTimeout(timer);
    } catch {
      return;
    }
  }, [key]);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md gap-6 rounded-3xl border border-amber-100 bg-white p-6 text-stone-950 shadow-[0_20px_60px_rgba(35,25,0,0.18)] sm:p-7">
        <DialogHeader className="space-y-2 pr-10 text-left">
          <DialogTitle className="text-xl font-semibold leading-tight tracking-tight sm:text-2xl">
            {t("Invite someone to support {group}", { group: groupName })}
          </DialogTitle>
          <DialogDescription className="text-sm leading-6 text-stone-600 sm:text-base">
            {t(
              "Ask someone to help with school fees or books. You can also share your community’s work on your impact profile with permission.",
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <Button
            asChild
            className="h-12 w-full justify-between rounded-2xl bg-[#ffdf45] px-5 text-sm font-semibold text-stone-950 shadow-none hover:bg-[#f5d332] hover:shadow-none focus-visible:ring-stone-900/30"
          >
            <Link onClick={() => setOpen(false)} href={groupPath + "/invite"}>
              {t("Share my invitation")}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="h-12 w-full rounded-2xl border-stone-200 bg-white px-5 text-sm font-medium text-stone-800 shadow-none hover:border-stone-300 hover:bg-stone-50 hover:text-stone-950"
          >
            <Link onClick={() => setOpen(false)} href={groupPath + "/forms"}>
              {t("Write an impact story")}
            </Link>
          </Button>
          <button
            type="button"
            className="min-h-11 rounded-xl px-4 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-50 hover:text-stone-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-900/30 focus-visible:ring-offset-2"
            onClick={() => setOpen(false)}
          >
            {t("Remind me later")}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

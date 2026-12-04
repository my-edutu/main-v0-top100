"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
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
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t("Invite someone to support {group}", { group: groupName })}
          </DialogTitle>
          <DialogDescription>
            {t(
              "Ask someone to help with school fees or books. You can also share your community’s work on your impact profile with permission.",
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 text-sm">
          <Link
            onClick={() => setOpen(false)}
            className="font-semibold underline"
            href={groupPath + "/invite"}
          >
            {t("Share my invitation")}
          </Link>
          <Link
            onClick={() => setOpen(false)}
            className="underline"
            href={groupPath + "/forms"}
          >
            {t("Write an impact story")}
          </Link>
          <button
            className="justify-self-start py-2"
            onClick={() => setOpen(false)}
          >
            {t("Remind me later")}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

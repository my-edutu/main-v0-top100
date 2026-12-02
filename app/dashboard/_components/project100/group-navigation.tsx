"use client";

import { useProject100Locale } from "./language";
import Link from "next/link";
import { HandHeart, House, UsersRound } from "lucide-react";
import { getProject100GroupNavigation, project100GroupTabs } from "@/lib/project100/impact/navigation";
import { NavigationPending } from "../navigation-pending";
import { useMobileKeyboard } from "../use-mobile-keyboard";

const icons = { overview: House, contribute: HandHeart, community: UsersRound };

export function Project100GroupNavigation({ navigation }: {
  navigation: NonNullable<ReturnType<typeof getProject100GroupNavigation>>;
}) {
  const { t } = useProject100Locale();
  const keyboardOpen = useMobileKeyboard();
  if (keyboardOpen) return null;

  return (
    <nav aria-label={t("Project100 group navigation")} className="hub-bottom-nav p100-bottom-nav fixed z-50">
      <div className="grid grid-cols-3">
        {project100GroupTabs.map(tab => {
          const Icon = icons[tab.id];
          const active = tab.id === navigation.active;

          return (
            <Link
              key={tab.id}
              href={navigation.groupPath + tab.suffix}
              prefetch
              aria-label={t(tab.label)}
              aria-current={active ? "page" : undefined}
              className="relative flex min-w-0 flex-col items-center justify-center px-1 text-[11px] font-medium"
            >
              <span className="grid h-7 place-items-center">
                <Icon size={20} strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span>{t(tab.label)}</span>
              <NavigationPending announceOnly label={t("Opening page")} />
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

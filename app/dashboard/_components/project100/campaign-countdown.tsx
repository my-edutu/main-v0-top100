import { useProject100Locale } from "./language";
import { useEffect, useState } from "react";
import { project100CampaignClose } from "@/lib/project100/impact/campaign";

const minute = 60_000;
const launchMinute = Date.parse("2026-12-01T00:00:00+01:00") / minute;
const closingMinute = project100CampaignClose / minute;

function currentMinute() {
  return Math.floor(Date.now() / minute);
}

function remainingTimeLabel(now: number, t: ReturnType<typeof useProject100Locale>["t"]) {
  const beforeLaunch = now < launchMinute;
  const minutesLeft = (beforeLaunch ? launchMinute : closingMinute) - now;
  const days = Math.floor(minutesLeft / 1440);
  const hours = Math.floor(minutesLeft / 60) % 24;
  const minutes = minutesLeft % 60;
  const duration = days > 0 ? t("{days}d {hours}h", { days, hours }) : t("{hours}h {minutes}m", { hours, minutes });
  return t(beforeLaunch ? "Starts in {duration}" : "{duration} left", { duration });
}

export function Project100CampaignCountdown() {
  const { t } = useProject100Locale();
  // The group workspace mounts after the browser loads its group data.
  const [now, setNow] = useState(currentMinute);
  const ended = now >= closingMinute;

  useEffect(() => {
    if (ended) return;
    const timer = window.setInterval(() => setNow(currentMinute()), 1_000);
    return () => window.clearInterval(timer);
  }, [ended]);

  return (
    <div className="p100-campaign-countdown">
      <div>
        <span className="p100-campaign-countdown-label">{t("Two-month campaign")}</span>
        <span className="p100-campaign-countdown-dates">
          <time dateTime="2026-12-01">{t("1 Dec 2026")}</time> – <time dateTime="2027-01-31">{t("31 Jan 2027")}</time>
        </span>
      </div>
      {ended ? (
        <strong>{t("Campaign ended")}</strong>
      ) : (
        <strong role="timer">{remainingTimeLabel(now, t)}</strong>
      )}
    </div>
  );
}

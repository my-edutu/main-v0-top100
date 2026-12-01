import { useEffect, useState } from "react";

const minute = 60_000;
const launchMinute = Date.parse("2026-12-01T00:00:00+01:00") / minute;
// The campaign runs through 31 January in Lagos.
const closingMinute = Date.parse("2027-02-01T00:00:00+01:00") / minute;

function currentMinute() {
  return Math.floor(Date.now() / minute);
}

function remainingTimeLabel(now: number) {
  const beforeLaunch = now < launchMinute;
  const minutesLeft = (beforeLaunch ? launchMinute : closingMinute) - now;
  const days = Math.floor(minutesLeft / 1440);
  const hours = Math.floor(minutesLeft / 60) % 24;
  const minutes = minutesLeft % 60;
  const duration = days > 0 ? `${days}d ${hours}h` : `${hours}h ${minutes}m`;
  return beforeLaunch ? `Starts in ${duration}` : `${duration} left`;
}

export function Project100CampaignCountdown() {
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
        <span className="p100-campaign-countdown-label">Two-month campaign</span>
        <span className="p100-campaign-countdown-dates">
          <time dateTime="2026-12-01">1 Dec 2026</time> – <time dateTime="2027-01-31">31 Jan 2027</time>
        </span>
      </div>
      {ended ? (
        <strong>Campaign ended</strong>
      ) : (
        <strong role="timer">{remainingTimeLabel(now)}</strong>
      )}
    </div>
  );
}

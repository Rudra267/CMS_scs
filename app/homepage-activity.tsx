"use client";

import { useEffect, useState } from "react";

function formatTimestamp(value: string | null) {
  if (!value) return "No updates yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "No updates yet";
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const dayLabel = sameDay(date, today) ? "Today" : sameDay(date, yesterday) ? "Yesterday" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
  return `${dayLabel}, ${new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date)}`;
}

export default function HomepageActivity({ branchId }: { branchId?: string }) {
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    fetch(`/api/homepage-activity${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`, { cache: "no-store" })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error("Unable to load activity")))
      .then((data) => { if (active) setLastUpdated(data.lastUpdated); })
      .catch(() => { if (active) setLastUpdated(null); });
    return () => { active = false; };
  }, [branchId]);
  return <div className="card-footer"><span>Last updated <strong>{formatTimestamp(lastUpdated)}</strong></span><a href="#activity">View activity <span aria-hidden="true">→</span></a></div>;
}

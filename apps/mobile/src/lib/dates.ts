import type { IsoDate } from '@bitelens/core';

/** Today's calendar date on this device, as 'YYYY-MM-DD'. */
export function todayIso(now: Date = new Date()): IsoDate {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** "4 April" (or with the year when `withYear`), in the user's language. */
export function formatDay(date: IsoDate, locale: string, withYear = false): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Range such as "4 April and 30 May"; adds years when the dates fall in different years. */
export function needsYear(a: IsoDate, b: IsoDate, today: IsoDate): boolean {
  return a.slice(0, 4) !== today.slice(0, 4) || b.slice(0, 4) !== today.slice(0, 4);
}

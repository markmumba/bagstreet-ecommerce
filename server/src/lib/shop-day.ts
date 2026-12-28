const DAY_MS = 24 * 60 * 60 * 1000;
// Kenya is UTC+3 all year.
const NAIROBI_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * The shop's calendar day (Nairobi). The database runs on UTC, where CURRENT_DATE only changes at
 * 3am in Kenya. `start` is that day's midnight as an instant, for comparing with timestamps.
 */
export function shopDay(daysAgo = 0, now: Date = new Date()): { date: string; start: string } {
    const date = new Date(now.getTime() + NAIROBI_OFFSET_MS - daysAgo * DAY_MS).toISOString().slice(0, 10);
    return { date, start: new Date(`${date}T00:00:00+03:00`).toISOString() };
}

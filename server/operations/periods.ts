// Start of Cairo calendar periods in UTC, including Egypt's DST transitions.
const cairoDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Cairo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
function dateKey(date: Date) {
  const parts = Object.fromEntries(
    cairoDate.formatToParts(date).map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function startOfDate(key: string) {
  const approximate = Date.parse(key + "T00:00:00Z");
  let low = approximate - 18 * 3600000,
    high = approximate + 18 * 3600000;
  // Find the first instant of the date; midnight can be skipped by DST.
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (dateKey(new Date(middle)) < key) low = middle;
    else high = middle;
  }
  return new Date(high).toISOString().slice(0, 19).replace("T", " ");
}
export function cairoPeriodStarts(now = new Date()) {
  const today = dateKey(now);
  return {
    today: startOfDate(today),
    month: startOfDate(today.slice(0, 7) + "-01"),
    year: startOfDate(today.slice(0, 4) + "-01-01"),
  };
}

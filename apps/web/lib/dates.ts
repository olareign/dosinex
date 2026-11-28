/**
 * Dates in words people read outside the app (emails), in the business time zone: "27 Oct 2026, 9:12 AM WAT".
 * Screens use <LocalTime>, which shows the reader's own zone; an email cannot know it, so it says WAT.
 */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Africa/Lagos",
  }).format(d);
  return `${date}, ${time} WAT`;
}

/** The weeks of a month, Monday first, with the days either side so every week is full. */
export function weeksOf(year: number, month: number): Date[][] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const rows = Math.ceil((lead + new Date(year, month + 1, 0).getDate()) / 7);
  return Array.from({ length: rows }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => new Date(year, month, 1 - lead + w * 7 + d)),
  );
}

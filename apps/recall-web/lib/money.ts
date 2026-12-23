export type Currency = "usd" | "ngn";
/** From cents or kobo to words: "$4", "$1.29", "₦4,500". Naira is shown without kobo. */
export function say(currency: Currency, small: number): string {
  if (currency === "ngn") return `₦${Math.round(small / 100).toLocaleString("en")}`;
  return `$${(small / 100).toFixed(Math.round(small) % 100 ? 2 : 0)}`;
}

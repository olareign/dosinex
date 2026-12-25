/**
 * The payment someone has just come back from. We put `reference` on the return address and Paystack adds its own, so
 * the page is handed the same reference twice, as a list. Reading that list as text matched no payment at all.
 */
export function returnedReference(param: string | string[] | undefined): string | null {
  const reference = Array.isArray(param) ? param[0] : param;
  return reference && reference.length <= 100 ? reference : null;
}

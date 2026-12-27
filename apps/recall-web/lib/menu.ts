/**
 * The side menu is "full" or "small", kept on <html> so the right one is there before the first paint.
 * On a laptop the choice is remembered. On a tablet it starts as icons and on a phone it starts closed; there "full"
 * lies over the page.
 */
export const WIDE = "(min-width: 1100px)";
export const MENU_KEY = "recall-menu";
export const MENU_START = `try{document.documentElement.dataset.menu=!matchMedia("${WIDE}").matches||localStorage.getItem("${MENU_KEY}")==="small"?"small":"full"}catch(e){}`;

type Place = { path: string; state: string | null; kind: string | null };
/** Which entry a page belongs to. Stories are the memory page with a filter on, so the address alone is not enough. */
export function isHere(href: string, { path, state, kind }: Place): boolean {
  const stories = path === "/memory" && state === "kept" && kind === "story";
  if (href.startsWith("/memory?")) return stories;
  if (href === "/memory") return path === "/memory" && !stories;
  // Payments has an entry of its own.
  if (href === "/plan") return path === "/plan";
  return path === href || path.startsWith(`${href}/`);
}

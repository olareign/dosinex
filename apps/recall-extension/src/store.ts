/** What the extension keeps in this browser. Cues are never written down: they live in the open panel only. */
export type SiteAnswer = "yes" | "no";
export type CardPlace = { x: number; y: number; solid: number };
type Local = {
  /** Reads cues and nothing else. Ends when the person signs out here, or disconnects this browser in Recall. */
  link?: { token: string; expiresAt: string };
  /** Whether the interview on each site allows notes, as the person answered. Never sent anywhere. */
  sites?: Record<string, SiteAnswer>;
  /** Where the answer card was left, and how solid it is. */
  card?: CardPlace;
};
type Session = {
  /** The person said they are sharing their screen, so every panel stays covered until they say they have stopped. */
  sharing?: boolean;
  /** When Recall was last opened on a tab. It tells a panel that is already open to look at the address again. */
  openedAt?: number;
  /** The tab Recall was last opened on: the one a live call may hear. */
  call?: { id: number; host: string } | null;
  /** A live call is being heard right now. */
  live?: boolean;
  /** The tab whose address the browser kept back then: one of its own pages, until it loads something else. -1: none. */
  hidden?: number;
};

export const getLocal = (): Promise<Local> => chrome.storage.local.get(["link", "sites", "card"]);
export const getSession = (): Promise<Session> =>
  chrome.storage.session.get(["sharing", "openedAt", "hidden", "call", "live"]);
export const setSession = (v: Session): Promise<void> => chrome.storage.session.set(v);
export const saveCard = (card: CardPlace): Promise<void> => chrome.storage.local.set({ card });
export const saveLink = (link: Local["link"]): Promise<void> =>
  link ? chrome.storage.local.set({ link }) : chrome.storage.local.remove("link");
export async function answerSite(host: string, answer: SiteAnswer | null): Promise<void> {
  const sites = { ...(await getLocal()).sites };
  if (answer) sites[host] = answer;
  else delete sites[host];
  await chrome.storage.local.set({ sites });
}

import type { FromCard, ToCard } from "../../recall-extension/src/live";
import type { CardBridge } from "./overlay";

/*
 * Stands in for the browser extension around its card, which then runs here unchanged. It also tells the app how tall
 * the card is, so the window is never larger than what can be seen and nothing under it is blocked.
 */
{
  const { send, tall, on } = (window as unknown as { recallCardApp: CardBridge }).recallCardApp;
  const id = "recall-desktop";
  Object.assign(globalThis, {
    chrome: {
      runtime: {
        id,
        sendMessage: (m: FromCard) => Promise.resolve(send(m)),
        onMessage: { addListener: (f: (m: ToCard, sender: { id: string }) => void) => on((m) => f(m, { id })) },
      },
    },
  });
  const size = new ResizeObserver(([e]) => tall(Math.ceil((e!.target as HTMLElement).offsetHeight)));
  new MutationObserver(() => {
    const host = document.getElementById("dosinex-recall-card");
    if (host) size.observe(host);
  }).observe(document.documentElement, { childList: true });
}

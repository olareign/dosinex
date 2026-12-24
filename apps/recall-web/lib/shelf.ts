/*
 * Saved videos, kept by the browser on this device and nowhere else. Each belongs to one account, so the next person to
 * sign in on a shared computer does not see them.
 */
export type Saved = {
  id: string;
  owner: string;
  demo: boolean;
  title: string;
  seconds: number;
  createdAt: string;
  data: Blob;
};
const STORE = "videos";

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("recall-videos", 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  });
async function shelf<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const t = db.transaction(STORE, mode);
      const r = job(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => no(t.error ?? r.error);
    });
  } finally {
    db.close();
  }
}

export async function savedVideos(owner: string): Promise<Saved[]> {
  const all = await shelf<Saved[]>("readonly", (s) => s.getAll());
  // Every visitor to the demo is a new person, so an earlier visitor's videos have no owner left.
  for (const old of all) if (old.demo && old.owner !== owner) await removeVideo(old.id);
  return all.filter((v) => v.owner === owner).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
export async function saveVideo(v: Saved): Promise<void> {
  // Asks the browser not to clear them when space runs short. It may say no, and saving still works.
  await navigator.storage?.persist?.().catch(() => false);
  await shelf("readwrite", (s) => s.put(v));
}
export const removeVideo = (id: string) => shelf("readwrite", (s) => s.delete(id));
export async function removeVideos(owner: string): Promise<void> {
  for (const v of await savedVideos(owner)) await removeVideo(v.id);
}

export const sayFile = (type: string) => (type.includes("mp4") ? "mp4" : "webm");
/** "Hello to Harbour Pay" becomes hello-to-harbour-pay.mp4. */
export const fileName = (title: string, type: string) =>
  `${
    title
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 60) || "video"
  }.${sayFile(type)}`;
export const saySize = (bytes: number) =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`;

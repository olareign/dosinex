/** Sends a file to a one-use address, saying how far it is. `fetch` cannot tell that yet, so this uses the older way. */
export function sendVideo(
  address: string,
  file: Blob,
  type: string,
  onPart: (part: number) => void,
  stop: AbortSignal,
) {
  return new Promise<boolean>((done) => {
    const x = new XMLHttpRequest();
    x.open("PUT", address);
    x.setRequestHeader("Content-Type", type);
    x.upload.onprogress = (e) => e.lengthComputable && onPart(e.loaded / e.total);
    x.onload = () => done(x.status >= 200 && x.status < 300);
    x.onerror = x.onabort = x.ontimeout = () => done(false);
    stop.addEventListener("abort", () => x.abort(), { once: true });
    if (stop.aborted) return done(false);
    x.send(file);
  });
}

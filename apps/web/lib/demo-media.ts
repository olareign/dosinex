import "server-only";

/*
 * Media the demo needs without anyone recording anything: a checkout screen to critique (SVG), camera and screen
 * stills (SVG drawings, clearly marked as demo), and a short voice answer (a quiet WAV tone). All fictitious.
 */

const enc = (s: string) => new TextEncoder().encode(s);

/** A deliberately flawed checkout screen: the pay button is hidden low and grey, the total is tiny, no delivery date. */
export function checkoutSvg(): Uint8Array {
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844" viewBox="0 0 390 844" font-family="Helvetica, Arial, sans-serif">
<rect width="390" height="844" fill="#ffffff"/>
<rect width="390" height="64" fill="#f1f5f9"/>
<text x="20" y="40" font-size="18" font-weight="700" fill="#0f172a">Checkout</text>
<text x="300" y="40" font-size="12" fill="#94a3b8">Step 3 of 5</text>
<g font-size="15" fill="#0f172a">
<rect x="20" y="90" width="64" height="64" rx="8" fill="#e2e8f0"/><text x="98" y="114">Wireless earbuds</text><text x="98" y="138" fill="#64748b" font-size="13">Qty 1</text><text x="300" y="114">₦38,500</text>
<rect x="20" y="172" width="64" height="64" rx="8" fill="#e2e8f0"/><text x="98" y="196">Phone case</text><text x="98" y="220" fill="#64748b" font-size="13">Qty 2</text><text x="300" y="196">₦9,000</text>
</g>
<text x="20" y="276" font-size="13" fill="#64748b">Have a promo code? Enter it to save on your order today</text>
<rect x="20" y="288" width="350" height="44" rx="6" fill="#fff" stroke="#e2e8f0"/>
<rect x="20" y="350" width="350" height="44" rx="6" fill="#fff" stroke="#e2e8f0"/><text x="32" y="377" font-size="14" fill="#cbd5e1">Card number</text>
<rect x="20" y="404" width="170" height="44" rx="6" fill="#fff" stroke="#e2e8f0"/><text x="32" y="431" font-size="14" fill="#cbd5e1">MM / YY</text>
<rect x="200" y="404" width="170" height="44" rx="6" fill="#fff" stroke="#e2e8f0"/><text x="212" y="431" font-size="14" fill="#cbd5e1">CVV</text>
<text x="20" y="478" font-size="11" fill="#94a3b8">Total ₦47,500 (delivery calculated later)</text>
<rect x="20" y="700" width="170" height="34" rx="4" fill="#e2e8f0"/><text x="76" y="722" font-size="12" fill="#94a3b8">Pay now</text>
<rect x="200" y="700" width="170" height="34" rx="4" fill="#4338ca"/><text x="232" y="722" font-size="12" fill="#ffffff">Continue shopping</text>
</svg>`);
}

/** A camera or screen still for the demo, drawn rather than captured. */
export function stillSvg(kind: "camera" | "screen", n: number, extra = ""): Uint8Array {
  if (kind === "screen")
    return enc(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400" font-family="Helvetica, Arial, sans-serif">
<rect width="640" height="400" fill="#0f172a"/><rect x="20" y="20" width="600" height="360" rx="8" fill="#fafafd"/>
<rect x="20" y="20" width="600" height="36" rx="8" fill="#e0e7ff"/><text x="36" y="44" font-size="14" fill="#312e81">Software developer check · Dosinex</text>
<rect x="40" y="76" width="360" height="280" rx="6" fill="#f7f8fc" stroke="#cbd5e1"/>
${Array.from({ length: 9 }, (_, i) => `<rect x="56" y="${92 + i * 28}" width="${120 + ((i * 53 + n * 17) % 200)}" height="10" rx="5" fill="#c7d2fe"/>`).join("")}
<rect x="420" y="76" width="180" height="280" rx="6" fill="#0f172a"/><text x="434" y="100" font-size="12" fill="#86efac">Passed  Standard VAT</text>
<text x="20" y="396" font-size="11" fill="#94a3b8">Demo still ${n}</text></svg>`);
  return enc(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360" font-family="Helvetica, Arial, sans-serif">
<defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cbd5e1"/><stop offset="1" stop-color="#94a3b8"/></linearGradient></defs>
<rect width="480" height="360" fill="url(#w)"/><rect x="0" y="250" width="480" height="110" fill="#64748b"/>
<circle cx="240" cy="150" r="58" fill="#7c5a43"/><rect x="150" y="214" width="180" height="146" rx="60" fill="#1e3a8a"/>
${extra === "phone" ? '<rect x="360" y="230" width="44" height="78" rx="8" fill="#111827" stroke="#e5e7eb" stroke-width="3"/>' : ""}
<rect x="10" y="10" width="120" height="24" rx="12" fill="rgba(0,0,0,.5)"/><text x="22" y="27" font-size="12" fill="#fff">Demo camera ${n}</text></svg>`);
}

/** A short, quiet WAV (mono, 8 kHz): a soft tone that fades, standing in for a recorded voice answer. */
export function toneWav(seconds = 3): Uint8Array {
  const rate = 8000;
  const n = rate * seconds;
  const buf = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => buf.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  buf.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  buf.setUint32(16, 16, true);
  buf.setUint16(20, 1, true);
  buf.setUint16(22, 1, true);
  buf.setUint32(24, rate, true);
  buf.setUint32(28, rate * 2, true);
  buf.setUint16(32, 2, true);
  buf.setUint16(34, 16, true);
  str(36, "data");
  buf.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const v = Math.sin(2 * Math.PI * 330 * t) * 0.12 * (1 - t / seconds);
    buf.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return new Uint8Array(buf.buffer);
}

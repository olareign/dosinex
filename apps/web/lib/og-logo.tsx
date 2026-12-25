import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The logo on every link-preview picture. Its navy letters need a light ground; the card's indigo would swallow them. */
export async function OgLogo({ height }: { height: number }) {
  const file = await readFile(join(process.cwd(), "public/brand/dosinex-logo.png"), "base64");
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        padding: `${Math.round(height * 0.3)}px ${Math.round(height * 0.54)}px`,
        borderRadius: Math.round(height * 0.4),
        background: "#ffffff",
      }}
    >
      <img
        src={`data:image/png;base64,${file}`}
        alt="Dosinex"
        width={Math.round(height * (720 / 152))}
        height={height}
      />
    </div>
  );
}

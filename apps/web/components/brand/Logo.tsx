import Image from "next/image";
// Imported, not linked by path: the address carries a hash of the file, so a changed logo is never served from cache.
import logoOnDark from "@/public/brand/dosinex-logo-light.png";
import logoOnLight from "@/public/brand/dosinex-logo.png";
import markOnDark from "@/public/brand/dosinex-mark-ondark.svg";
import markOnLight from "@/public/brand/dosinex-mark.svg";

// Both files are 720x152; the display size follows from the height asked for.
const RATIO = 720 / 152;

/**
 * The D on its own. Its navy stroke would disappear on a dark surface, so there is a second file with that stroke in
 * lavender; both are rendered (eagerly, so it never pops in late) and the theme shows one (see
 * `.brand-mark-*` in sp.css).
 */
export function LogoMark({ size, className = "", alt = "" }: { size: number; className?: string; alt?: string }) {
  return (
    <>
      <Image
        src={markOnLight}
        alt={alt}
        width={size}
        height={size}
        loading="eager"
        className={`${className} brand-mark-onlight`.trim()}
      />
      <Image
        src={markOnDark}
        alt={alt}
        width={size}
        height={size}
        loading="eager"
        className={`${className} brand-mark-ondark`.trim()}
      />
    </>
  );
}

/**
 * The Dosinex wordmark. The dark-lettered file reads on light surfaces and the light-lettered one on dark ones. On
 * the themed screens both are rendered (eagerly, so a theme switch never shows a gap) and the page's theme shows one
 * of them (see `.brand-logo-*` in sp.css). `onDark` is for surfaces that are always dark, like the marketing footer,
 * where only the light-lettered file is needed.
 */
export function Logo({
  height = 28,
  onDark = false,
  withMark = false,
}: {
  height?: number;
  onDark?: boolean;
  /** Also renders the D mark on its own, which a collapsed side menu shows in place of the full logo. */
  withMark?: boolean;
}) {
  const width = Math.round(height * RATIO);
  if (onDark) {
    return (
      <Image src={logoOnDark} alt="Dosinex" width={width} height={height} loading="eager" className="brand-logo" />
    );
  }
  return (
    <>
      {withMark && <LogoMark size={30} alt="Dosinex" className="brand-mark" />}
      <Image
        src={logoOnLight}
        alt="Dosinex"
        width={width}
        height={height}
        loading="eager"
        className="brand-logo brand-logo-onlight"
      />
      <Image
        src={logoOnDark}
        alt="Dosinex"
        width={width}
        height={height}
        loading="eager"
        className="brand-logo brand-logo-ondark"
      />
    </>
  );
}

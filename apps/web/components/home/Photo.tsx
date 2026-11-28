import Image from "next/image";

/** A site photo that fills its parent. The parent sets the shape; the picture covers it. */
export function Photo({ src, alt, preload = false }: { src: string; alt: string; preload?: boolean }) {
  return (
    <Image src={src} alt={alt} fill preload={preload} sizes="(max-width: 700px) 100vw, 50vw" className="hm-photo" />
  );
}

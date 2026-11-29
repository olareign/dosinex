import Image from "next/image";

/** A site photo that fills its parent. The parent sets the shape; the picture covers it, framed on `focus`. */
export function Photo({
  src,
  alt,
  preload = false,
  focus,
}: {
  src: string;
  alt: string;
  preload?: boolean;
  focus?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      preload={preload}
      sizes="(max-width: 700px) 100vw, 50vw"
      className="hm-photo"
      style={focus ? { objectPosition: focus } : undefined}
    />
  );
}

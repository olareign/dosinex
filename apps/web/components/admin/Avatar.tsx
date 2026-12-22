/** Initials in a soft circle. The colour comes from the name, so a person looks the same everywhere. */
export function Avatar({ name, small }: { name: string; small?: boolean }) {
  const words = name.split(/[\s@._-]+/).filter(Boolean);
  const initials = `${words[0]?.[0] ?? "?"}${words[1]?.[0] ?? ""}`.toUpperCase();
  const hue = [...name].reduce((n, c) => n + c.charCodeAt(0), 0) % 3;
  return (
    <span className={`ad-av ad-av--${hue}${small ? " ad-av--sm" : ""}`} aria-hidden="true">
      {initials}
    </span>
  );
}

import { LayoutGrid } from "lucide-react";
import Link from "next/link";
import { CoverImage } from "@/components/sp/CoverImage";
import type { FeaturedUser } from "@/lib/showcase";

/** One featured page: their photo, who they are, and how much work it shows. */
export function FeaturedCard({ user, rank }: { user: FeaturedUser; rank: number }) {
  return (
    <Link href={`/${user.slug}`} className="mk-example mk-lift">
      <div className={user.isPerson ? "mk-example-photo mk-example-photo--person" : "mk-example-photo"}>
        <CoverImage cover={user.cover} sizes="(max-width: 700px) 100vw, 360px" />
        <span className="mk-rank-badge">
          <span className={rank === 1 ? "mk-rank mk-rank--top" : "mk-rank"}>
            {rank === 1 ? "#1 most visited" : `#${rank}`}
          </span>
        </span>
      </div>
      <div className="mk-example-body">
        <div>
          <b className="mk-featured-name">{user.name}</b>
          <span className="mk-muted mk-featured-role">
            {[user.headline, user.location].filter(Boolean).join(" · ")}
          </span>
          <span className="mk-featured-slug">/{user.slug}</span>
        </div>
        <div className="mk-featured-stats">
          <span>
            <LayoutGrid size={15} strokeWidth={1.8} aria-hidden="true" />
            {user.projects} {user.projects === 1 ? "project" : "projects"}
          </span>
        </div>
      </div>
    </Link>
  );
}

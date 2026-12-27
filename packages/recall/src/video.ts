import { z } from "zod";

/*
 * Videos kept online. A video stays on the person's device until they ask for an online copy, so this describes only
 * those copies. The file goes from the browser to private storage and back, never through our servers.
 */

/** What a plan gives for video. The names are the ones the admin's settings and the prices page use. */
export type VideoPlan = {
  /** The longest one video can be. */
  videoMinutes: number;
  /** How many different videos can be downloaded. */
  videoDownloads: number;
  /** Room for copies kept online, in millions of bytes. */
  videoSpaceMb: number;
};
/** The lengths offered, in seconds. A plan opens the ones up to its own. */
export const VIDEO_LENGTHS = [30, 60, 120, 180, 300, 600, 900, 1200] as const;
export const VIDEO_LONGEST_MINUTES = 20;
/** What this person can do now. Null: not counted. */
export type VideoAllowance = {
  minutes: number;
  downloads: { left: number; of: number } | null;
  space: { usedBytes: number; ofBytes: number };
};
export const VideoKeyInput = z.object({ key: z.uuid() });

const FHD_BITS = 8_000_000;
const HD_BITS = 2_500_000;
const SOUND_BITS = 128_000;
/** Up to five minutes a video is Full HD. Longer ones are HD, or nobody could send them. */
export const isLong = (seconds: number) => seconds > 300;
/**
 * Bits a second for the picture: enough for its size, and never so many that a video of this length would not fit in
 * the space the person has online.
 */
export function videoBits(width: number, height: number, seconds = 300, spaceBytes = Infinity): number {
  const good = Math.min(isLong(seconds) ? HD_BITS : FHD_BITS, Math.max(HD_BITS, width * height * 30 * 0.11));
  const fits = (spaceBytes * 8 * 0.9) / seconds - SOUND_BITS;
  return Math.round(Math.max(1_200_000, Math.min(good, fits)));
}
/** About how big a video of this length gets, at the most. */
export const videoSize = (seconds: number, spaceBytes = Infinity) =>
  ((videoBits(1920, 1080, seconds, spaceBytes) + SOUND_BITS) / 8) * seconds;
/** "850 MB", "1 GB". */
export const saySpace = (mb: number) => (mb >= 1000 ? `${Number((mb / 1000).toFixed(1))} GB` : `${Math.round(mb)} MB`);

/** Twenty minutes in HD is about 395 MB. */
export const VIDEO_MAX_BYTES = 450_000_000;
export const VIDEO_TYPES = ["video/mp4", "video/webm"] as const;
export type VideoType = (typeof VIDEO_TYPES)[number];

export const KeepVideoInput = z.object({
  /** The video's own id on the device, so asking twice never keeps two copies. */
  key: z.uuid(),
  title: z.string().trim().min(1).max(120),
  seconds: z.number().min(0).max(3600),
  bytes: z
    .number()
    .int()
    .min(1, "This video is empty")
    .max(VIDEO_MAX_BYTES, "This video is bigger than 450 MB, which is the most that can be kept online"),
  type: z.enum(VIDEO_TYPES, { error: "Only MP4 and WebM videos can be kept online" }),
});
export type KeepVideoInput = z.infer<typeof KeepVideoInput>;

export type OnlineVideo = {
  id: string;
  key: string;
  title: string;
  seconds: number;
  bytes: number;
  type: VideoType;
  createdAt: string;
};
/** Where the browser sends the file. Null when it has already arrived. */
export type KeepVideoStart = { video: OnlineVideo; upload: string | null };
/** `can`, `downloaded` (the videos' own ids): missing from an API older than them. */
export type OnlineVideos = { items: OnlineVideo[]; most: number; can?: VideoAllowance; downloaded?: string[] };
/** Both addresses stop working after an hour. No download address before the download is counted. */
export type OpenVideo = { watch: string; download: string | null };

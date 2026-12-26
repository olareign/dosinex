import { z } from "zod";

/*
 * Videos kept online. A video stays on the person's device until they ask for an online copy, so this describes only
 * those copies. The file goes from the browser to private storage and back, never through our servers.
 */

/** Five minutes at the recorder's best quality is about 260 MB. */
export const VIDEO_MAX_BYTES = 300_000_000;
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
    .max(VIDEO_MAX_BYTES, "This video is bigger than 300 MB, which is the most that can be kept online"),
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
export type OnlineVideos = { items: OnlineVideo[]; most: number };
/** Both addresses stop working after an hour. */
export type OpenVideo = { watch: string; download: string };

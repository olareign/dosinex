import type { Lang } from "@/content/code-task";
import type { DesignConfig } from "@/content/design-scene";
import type { Rule, Part } from "@/content/system-design";
import type { FrontendConfig, RecordingConfig } from "@/content/assessments";

/*
 * What the person's browser may know about a task question. Built on the server from the full settings: hidden tests
 * never appear here (only how many there are), and nothing else of the marking does either.
 */
export type PublicTask =
  | {
      kind: "code";
      fn: string;
      langs: Lang[];
      starters: Partial<Record<Lang, string>>;
      tests: { name: string; args: string; expected: string }[];
      hidden: number;
      timeoutMs: number;
    }
  | ({ kind: "frontend" } & FrontendConfig)
  | ({ kind: "design"; image: { id: string; name: string } | null } & DesignConfig)
  | { kind: "system"; parts: Part[]; rules: Rule[] }
  | ({ kind: "recording" } & RecordingConfig);

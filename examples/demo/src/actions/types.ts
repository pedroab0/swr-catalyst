import type { DemoKey } from "../keys";

/** The colour a call lights panels with: its group, or neutral for ids. */
export type Tone = "billing" | "id" | "members";

/** One swr-catalyst call, as the demo runs it and shows it in Last call. */
export type Action = {
  /** The code shown in Last call: the same call `run` makes. */
  code: string;
  /** Which panel keys the call reaches, to light them up. */
  hits: (key: DemoKey) => boolean;
  run: () => Promise<unknown>;
  tone: Tone;
  /** What a failure undid, shown after the error. */
  undo?: string;
};

export const inGroup = (group: string) => (key: DemoKey) =>
  [key.group ?? []].flat().includes(group);

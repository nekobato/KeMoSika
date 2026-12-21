/** Public rendering contract. IDs, input bindings and stored image names never cross the wire. */
import type { DecorationData, KeyboardKeyData, MouseData, MouseState } from "./types";

export type DisplayItem =
  | Omit<KeyboardKeyData, "codeMap" | "id" | "activationMode">
  | Omit<MouseData, "id">
  | Omit<DecorationData, "id" | "name">;

export type DisplayLayout = {
  width: number;
  height: number;
  items: DisplayItem[];
  assets: string[];
};

type Pose = { angle: number; speed: number };

export type DisplayFrame = {
  lit: number[];
  shifted: number[];
  mouse?: MouseState;
  motion?: { current: Pose; trail: Pose[] };
};

export type DisplayMessage =
  | { type: "layout"; layout: DisplayLayout }
  | { type: "frame"; frame: DisplayFrame }
  | { type: "ping" | "end" };

export const DISPLAY_PORT = 17843;
export const DISPLAY_PATH = "/kemo/";
export const RECONNECT_MS = 10_000;
export const HEARTBEAT_MS = 1000;
export const STALE_MS = 3000;

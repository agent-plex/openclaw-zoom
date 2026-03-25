import { resolveConfig } from "./config.js";
import type { ResolvedConfig } from "./types.js";

export default function setupEntry(api: any): ResolvedConfig {
  return resolveConfig(api.zoom);
}

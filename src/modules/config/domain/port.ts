import type { ConfigSummary } from "./types";

export interface ConfigPort {
  getSummary(): Promise<ConfigSummary>;
}

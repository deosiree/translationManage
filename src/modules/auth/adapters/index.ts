import { env, type ProviderType } from "@/shared/config/env";
import type { AuthPort } from "../domain/port";
import { GoAuthAdapter } from "./goAuthAdapter";
import { MockAuthAdapter } from "./mockAuthAdapter";

const mockAuthAdapter = new MockAuthAdapter();
const goAuthAdapter = new GoAuthAdapter();

export function getAuthPort(provider: ProviderType = env.authProvider): AuthPort {
  return provider === "go" ? goAuthAdapter : mockAuthAdapter;
}

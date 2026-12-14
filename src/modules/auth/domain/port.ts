import type { AuthSession, LoginCredentials, MockPresetAccount } from "./types";

export interface AuthPort {
  readonly provider: "mock" | "go";
  login(credentials: LoginCredentials): Promise<AuthSession>;
  quickLogin?(preset: MockPresetAccount): Promise<AuthSession>;
  logout(token: string | null): Promise<void>;
}

import { describe, expect, it } from "vitest";
import type { SyncBindingItem } from "@/modules/sync/types";

describe("sync binding model", () => {
  it("supports core sync states from prototype", () => {
    const item: SyncBindingItem = {
      id: "bind-1",
      productName: "develop",
      productPath: "root / develop",
      remoteUrl: "git@example.com:repo.git",
      branch: "develop",
      state: "synced",
    };
    expect(item.state).toBe("synced");
  });
});

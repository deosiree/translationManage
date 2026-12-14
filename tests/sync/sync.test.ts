import { describe, expect, it } from "vitest";
import { getSyncPort } from "@/modules/sync/adapters";
import { syncBindingsMockStore } from "@/modules/sync/adapters/mockSyncAdapter";
import { resetAllMockStores } from "@/shared/mock/storage";

describe("modules/sync MockSyncAdapter", () => {
  it("returns consistent seed bindings and resets cleanly", async () => {
    const port = getSyncPort("mock");
    const initial = await port.listBindings();
    expect(initial.length).toBeGreaterThanOrEqual(4);
    expect(initial.some((item) => item.state === "conflict")).toBe(true);

    syncBindingsMockStore.set([]);
    expect(await port.listBindings()).toEqual([]);

    resetAllMockStores();
    const restored = await port.listBindings();
    expect(restored.length).toBe(initial.length);
  });
});

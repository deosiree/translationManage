import { describe, expect, it } from "vitest";
import { createMockStore, resetAllMockStores } from "@/shared/mock/storage";

describe("shared/mock/storage", () => {
  it("persists updates and recovers from version mismatch or corrupt json", () => {
    const store = createMockStore({
      key: "tm_test_store_v1",
      version: 1,
      createSeed: () => ({ count: 1, items: ["a"] }),
    });

    expect(store.get()).toEqual({ count: 1, items: ["a"] });
    store.update((cur) => ({ count: cur.count + 1, items: [...cur.items, "b"] }));
    expect(store.get()).toEqual({ count: 2, items: ["a", "b"] });

    window.localStorage.setItem(
      "tm_test_store_v1",
      JSON.stringify({ version: 99, data: { count: 9 } })
    );
    expect(store.get()).toEqual({ count: 1, items: ["a"] });

    window.localStorage.setItem("tm_test_store_v1", "{bad-json");
    expect(store.get()).toEqual({ count: 1, items: ["a"] });
  });

  it("resets all registered stores via resetAllMockStores", () => {
    const storeA = createMockStore({
      key: "tm_test_reset_a",
      version: 1,
      createSeed: () => ({ value: "init-a" }),
    });
    const storeB = createMockStore({
      key: "tm_test_reset_b",
      version: 1,
      createSeed: () => ({ value: "init-b" }),
    });

    storeA.set({ value: "dirty-a" });
    storeB.set({ value: "dirty-b" });
    resetAllMockStores();

    expect(storeA.get()).toEqual({ value: "init-a" });
    expect(storeB.get()).toEqual({ value: "init-b" });
  });
});

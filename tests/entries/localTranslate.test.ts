import { afterEach, describe, expect, it } from "vitest";
import { MockEntriesAdapter } from "@/modules/entries/adapters/mockEntriesAdapter";
import {
  buildLocalTranslateConfig,
  DEFAULT_LOCAL_TRANSLATE_STEPS,
  moveLocalTranslateStep,
  resolveLocalSourceTranslations,
} from "@/modules/entries/domain/localTranslate";
import type { EntryLanguageCode, EntryRecord } from "@/modules/entries/domain/types";
import { getPublicEntriesPort } from "@/modules/public-entries/adapters";
import { resetAllMockStores } from "@/shared/mock/storage";

function makeEntry(overrides: Partial<EntryRecord> = {}): EntryRecord {
  return {
    id: "e-1",
    productId: "prod-develop",
    key: "k.1",
    entry: "确定",
    entryStatus: "active",
    translateStatus: "untranslated",
    reviewByLanguage: {
      english: "pending_review",
      russian: "pending_review",
      spanish: "pending_review",
      french: "pending_review",
      chinese: "pending_review",
    },
    tag: "ui",
    entrySource: "common.ts",
    diFileName: "common.dic",
    comment: "通用确认按钮",
    maxByte: 120,
    updater: "测试",
    updatedAt: "2026-12-24 10:00",
    translations: {
      english: "",
      russian: "",
      spanish: "",
      french: "",
      chinese: "确定",
    },
    ...overrides,
  };
}

describe("DP-02 local priority translation engine (INV-01)", () => {
  afterEach(() => {
    resetAllMockStores();
  });

  it("defaults to 公共词条库 first (enabled), followed by 产品 and 机翻, with zero AI sources", () => {
    expect(DEFAULT_LOCAL_TRANSLATE_STEPS.map((s) => s.id)).toEqual([
      "public_entries",
      "product",
      "machine",
    ]);
    expect(DEFAULT_LOCAL_TRANSLATE_STEPS[0]?.enabled).toBe(true);
    expect(DEFAULT_LOCAL_TRANSLATE_STEPS[1]?.enabled).toBe(false);
    expect(DEFAULT_LOCAL_TRANSLATE_STEPS[2]?.enabled).toBe(false);
  });

  it("reorders priority steps up/down safely within bounds", () => {
    const movedDown = moveLocalTranslateStep(
      DEFAULT_LOCAL_TRANSLATE_STEPS,
      "public_entries",
      "down"
    );
    expect(movedDown.map((s) => s.id)).toEqual(["product", "public_entries", "machine"]);

    const movedUp = moveLocalTranslateStep(movedDown, "machine", "up");
    expect(movedUp.map((s) => s.id)).toEqual(["product", "machine", "public_entries"]);

    // 边界不动
    const atTop = moveLocalTranslateStep(movedUp, "product", "up");
    expect(atTop.map((s) => s.id)).toEqual(["product", "machine", "public_entries"]);
  });

  it("resolves translations strictly in enabled priority order (first non-blank wins)", () => {
    const entry = makeEntry();
    const languages: EntryLanguageCode[] = ["english", "russian", "spanish"];
    const publicIndex = new Map<string, string>([
      [`english::${JSON.stringify(["确定", "通用确认按钮"])}`, "OK (Public)"],
    ]);
    const productLookup = (_entry: EntryRecord, lang: EntryLanguageCode) =>
      lang === "english" ? "Confirm (Product)" : lang === "russian" ? "Подтвердить" : "";

    // 公共词条库 > 产品 > 机翻
    const out1 = resolveLocalSourceTranslations({
      entry,
      languages,
      steps: [
        { id: "public_entries", enabled: true },
        { id: "product", enabled: true, productSourceIds: ["prod-mon-620"] },
        { id: "machine", enabled: true, machineEngine: "deepl" },
      ],
      publicIndex,
      resolveFromProducts: productLookup,
    });
    expect(out1.english).toBe("OK (Public)");
    expect(out1.russian).toBe("Подтвердить");
    expect(out1.spanish).toBe("[deepl] 确定");

    // 调序为 产品 > 公共词条库：英文应命中产品翻译
    const out2 = resolveLocalSourceTranslations({
      entry,
      languages,
      steps: [
        { id: "product", enabled: true, productSourceIds: ["prod-mon-620"] },
        { id: "public_entries", enabled: true },
        { id: "machine", enabled: false, machineEngine: "deepl" },
      ],
      publicIndex,
      resolveFromProducts: productLookup,
    });
    expect(out2.english).toBe("Confirm (Product)");
    expect(out2.russian).toBe("Подтвердить");
    expect(out2.spanish ?? "").toBe("");
  });

  it("integrates with MockEntriesAdapter and reads live public-entries store without touching glossary", async () => {
    const adapter = new MockEntriesAdapter();
    const page = await adapter.queryEntries({
      productId: "prod-develop",
      filter: {},
      page: 1,
      pageSize: 5,
    });
    const target = page.items[0];
    if (!target) throw new Error("Expected target entry");

    // 在公共词条库写入一条匹配「词条 + Comment」的记录
    const publicPort = getPublicEntriesPort();
    await publicPort.createEntry({
      entry: target.entry,
      comment: target.comment,
      tag: target.tag,
      entrySource: target.entrySource,
      diFileName: target.diFileName,
      maxByte: target.maxByte,
      translations: {
        english: "From Public Library EN",
        russian: "Из общей библиотеки",
        spanish: "",
        french: "",
        chinese: target.entry,
      },
    });

    // 清空 target 的 russian 以便无冲突自动写入，保留 english 触发冲突预览
    await adapter.updateEntryPatch("prod-develop", target.id, {
      translations: { russian: "" },
    });

    const config = buildLocalTranslateConfig({
      steps: [
        { id: "public_entries", enabled: true },
        { id: "machine", enabled: true, machineEngine: "youdao" },
      ],
      languages: ["english", "russian"],
      strategy: { conflictPolicy: "source", blankPolicy: "fill_non_blank" },
    });

    const dryRun = await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [target.id],
      languages: ["english", "russian"],
      config,
      strategy: config.strategy,
      status: "pending_review",
      dryRun: true,
    });
    expect(dryRun.updatedCount).toBe(1);
    expect(
      dryRun.conflictItems?.some((c) => c.sourceTranslation === "From Public Library EN")
    ).toBe(true);

    await adapter.preTranslate({
      productIds: ["prod-develop"],
      entryIds: [target.id],
      languages: ["russian"],
      config,
      strategy: config.strategy,
      status: "pending_review",
      dryRun: false,
    });

    const reloaded = await adapter.queryEntries({
      productId: "prod-develop",
      filter: { includeIds: [target.id] },
      page: 1,
      pageSize: 5,
    });
    expect(reloaded.items[0]?.translations.russian).toBe("Из общей библиотеки");
    expect(reloaded.items[0]?.entry).toBe(target.entry);
  });
});

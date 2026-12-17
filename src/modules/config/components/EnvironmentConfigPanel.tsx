import { useQueryClient } from "@tanstack/react-query";
import { Database, RotateCcw, Server, ShieldCheck, UserCog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { type MockPresetAccount, useAuthStore } from "@/modules/auth";
import { type BusinessModuleName, env, type ProviderType } from "@/shared/config/env";
import {
  AGGREGATE_SWITCH_DELAY_OPTIONS,
  DEFAULT_AGGREGATE_SWITCH_DELAY_MS,
  readAggregateSwitchDelayMs,
  resetAggregateSwitchDelayMs,
  writeAggregateSwitchDelayMs,
} from "@/shared/config/mockLatency";
import { useRuntimeConfigStore } from "@/shared/config/runtimeConfig";
import { listMockStores, resetAllMockStores, resetMockStoreByKey } from "@/shared/mock/storage";
import { ensureMockStoresRegistered } from "../adapters";
import { Badge, Button, cardClass, PageHeader, SectionHeader, tableHeadClass } from "./ConfigUi";

const MODULE_LABELS: readonly { key: BusinessModuleName; label: string }[] = [
  { key: "dashboard", label: "首页" },
  { key: "sync", label: "同步管理" },
  { key: "entries", label: "词条管理" },
  { key: "glossary", label: "术语库管理" },
  { key: "config", label: "配置管理" },
];

export function EnvironmentConfigPanel() {
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const quickLogin = useAuthStore((s) => s.quickLogin);

  const mockEnabled = useRuntimeConfigStore((s) => s.mockEnabled);
  const mockAuthEnabled = useRuntimeConfigStore((s) => s.mockAuthEnabled);
  const moduleProviders = useRuntimeConfigStore((s) => s.moduleProviders);
  const goApiTarget = useRuntimeConfigStore((s) => s.goApiTarget);
  const setMockEnabled = useRuntimeConfigStore((s) => s.setMockEnabled);
  const setMockAuthEnabled = useRuntimeConfigStore((s) => s.setMockAuthEnabled);
  const setModuleProvider = useRuntimeConfigStore((s) => s.setModuleProvider);
  const resetRuntimeConfig = useRuntimeConfigStore((s) => s.resetRuntimeConfig);

  const [storeRevision, setStoreRevision] = useState(0);
  const [storesReady, setStoresReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [aggregateDelayMs, setAggregateDelayMsState] = useState<number>(() =>
    readAggregateSwitchDelayMs()
  );

  // Reading storeRevision intentionally refreshes store item counts after resets
  const stores = storesReady && storeRevision >= 0 ? listMockStores() : [];

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    window.setTimeout(() => setNotice(null), 2400);
  }, []);

  useEffect(() => {
    let isMounted = true;
    void ensureMockStoresRegistered()
      .then(() => {
        if (isMounted) {
          setStoresReady(true);
        }
      })
      .catch(() => {
        if (isMounted) {
          showNotice("Mock 数据集目录加载失败");
        }
      });
    return () => {
      isMounted = false;
    };
  }, [showNotice]);

  async function handleToggleMockAuth(nextEnabled: boolean) {
    setMockAuthEnabled(nextEnabled);
    await queryClient.invalidateQueries();
    showNotice(nextEnabled ? "已开启 Mock 登录" : "已关闭 Mock 登录");
  }

  async function handleToggleMock(nextEnabled: boolean) {
    setMockEnabled(nextEnabled);
    await queryClient.invalidateQueries();
    showNotice(nextEnabled ? "已开启 Mock 模式" : "已关闭业务 Mock，切换为 Go 接口模式");
  }

  async function handleModuleProviderChange(
    moduleKey: BusinessModuleName,
    nextProvider: ProviderType
  ) {
    setModuleProvider(moduleKey, nextProvider);
    await queryClient.invalidateQueries();
  }

  async function handleResetAllStores() {
    resetAllMockStores();
    await queryClient.invalidateQueries();
    setStoreRevision((v) => v + 1);
    showNotice("已重置全部 Mock 种子数据");
  }

  async function handleResetSingleStore(key: string, label: string) {
    resetMockStoreByKey(key);
    await queryClient.invalidateQueries();
    setStoreRevision((v) => v + 1);
    showNotice(`已重置「${label}」`);
  }

  async function handleResetConfig() {
    resetRuntimeConfig();
    resetAggregateSwitchDelayMs();
    setAggregateDelayMsState(DEFAULT_AGGREGATE_SWITCH_DELAY_MS);
    await queryClient.invalidateQueries();
    showNotice("已恢复默认环境配置");
  }

  async function handleSwitchIdentity(preset: MockPresetAccount) {
    await quickLogin(preset);
    const labelMap: Record<MockPresetAccount, string> = {
      admin: "系统管理员（全术语权限）",
      reviewer: "跨部门审核员（可切可见范围、无删除权）",
      translator: "普通译员（锁本部门、无删除权）",
      businessUser: "普通业务用户",
      readOnlyAuditor: "测试科只读审计员",
    };
    showNotice(`已切换体验身份为：${labelMap[preset]}`);
  }

  const identityPresets: readonly { preset: MockPresetAccount; label: string }[] = [
    { preset: "admin", label: "切为管理员" },
    { preset: "reviewer", label: "切为跨部门审核员" },
    { preset: "translator", label: "切为普通译员" },
    { preset: "businessUser", label: "切为普通业务用户" },
    { preset: "readOnlyAuditor", label: "切为测试科只读" },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
      <PageHeader
        eyebrow="开发 · 环境与数据源"
        title="环境配置"
        actions={
          <Badge tone={mockEnabled ? "blue" : "amber"}>
            {mockEnabled ? "Mock 已开启" : "已切换 Go 接口"}
          </Badge>
        }
      />

      {notice && (
        <div
          role="status"
          className="config-popover-enter rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
        >
          {notice}
        </div>
      )}

      <section className={`${cardClass} p-4`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <SectionHeader title="业务 Mock 数据开关" />
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                认证模式：{env.authProvider === "go" ? "Go 接口" : "Mock"}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Server className="h-3.5 w-3.5 text-slate-400" />
                Go 目标地址：{goApiTarget}
              </span>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={mockEnabled}
            aria-label="启用 Mock 模式"
            onClick={() => handleToggleMock(!mockEnabled)}
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border border-transparent transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 ${
              mockEnabled ? "bg-slate-900" : "bg-slate-200"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-3.5 w-3.5 translate-y-[2px] transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                mockEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
              }`}
            />
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="space-y-0.5">
            <div className="text-xs font-medium text-slate-700">Mock 登录开关</div>
            <div className="text-[11px] text-slate-500">
              仅开发环境生效，控制登录页快捷登录入口与 Mock 认证；不影响业务 Mock 数据开关。
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={mockAuthEnabled}
            aria-label="启用 Mock 登录"
            onClick={() => handleToggleMockAuth(!mockAuthEnabled)}
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border border-transparent transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/10 ${
              mockAuthEnabled ? "bg-slate-900" : "bg-slate-200"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-3.5 w-3.5 translate-y-[2px] transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                mockAuthEnabled ? "translate-x-[18px]" : "translate-x-[3px]"
              }`}
            />
          </button>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-3">
          <SectionHeader title="分模块数据源策略" />
          <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {MODULE_LABELS.map((item) => {
              const current = moduleProviders[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => handleModuleProviderChange(item.key, "mock")}
                      className={`rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                        current === "mock"
                          ? "bg-slate-900 font-medium text-white"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Mock
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModuleProviderChange(item.key, "go")}
                      className={`rounded-md px-2 py-0.5 text-[11px] transition-colors cursor-pointer ${
                        current === "go"
                          ? "bg-slate-900 font-medium text-white"
                          : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Go
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {mockEnabled ? (
        <div className="space-y-4">
          <section className={`${cardClass} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="primary"
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                  onClick={handleResetAllStores}
                >
                  重置全部 Mock 数据
                </Button>
                <Button variant="secondary" onClick={handleResetConfig}>
                  恢复默认环境配置
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="mr-1 inline-flex items-center gap-1 text-slate-500">
                  <UserCog className="h-3.5 w-3.5 text-slate-400" />
                  当前身份：{user?.displayName || user?.username}（{user?.department || "默认部门"}
                  ）
                </span>
                {identityPresets.map((item) => (
                  <Button
                    key={item.preset}
                    variant="secondary"
                    size="sm"
                    onClick={() => handleSwitchIdentity(item.preset)}
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
            </div>
          </section>

          <section className={`${cardClass} p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionHeader title="Mock 感知延迟" />
              <div className="flex items-center gap-2">
                <select
                  aria-label="Mock 聚合加载时长"
                  value={aggregateDelayMs}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    writeAggregateSwitchDelayMs(next);
                    setAggregateDelayMsState(readAggregateSwitchDelayMs());
                    showNotice(`聚合加载时长已设为 ${readAggregateSwitchDelayMs()}ms`);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                >
                  {AGGREGATE_SWITCH_DELAY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    resetAggregateSwitchDelayMs();
                    setAggregateDelayMsState(DEFAULT_AGGREGATE_SWITCH_DELAY_MS);
                    showNotice(`聚合加载时长已恢复默认 ${DEFAULT_AGGREGATE_SWITCH_DELAY_MS}ms`);
                  }}
                >
                  恢复默认
                </Button>
              </div>
            </div>
          </section>

          <section className={`${cardClass} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
              <Database className="h-3.5 w-3.5 text-slate-400" />
              <SectionHeader title="Mock 数据集" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr>
                    <th className={tableHeadClass}>Mock 数据集</th>
                    <th className={tableHeadClass}>所属模块</th>
                    <th className={tableHeadClass}>存储 Key</th>
                    <th className={tableHeadClass}>当前记录数</th>
                    <th className={`${tableHeadClass} text-right`}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {stores.map((item) => (
                    <tr
                      key={item.key}
                      className="border-b border-slate-100/90 transition-colors last:border-b-0 hover:bg-slate-50/70"
                    >
                      <td className="px-4 py-2.5 font-medium text-slate-800">{item.label}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{item.module}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-400">
                        {item.key}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{item.itemCount}</td>
                      <td className="px-4 py-2.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleResetSingleStore(item.key, item.label)}
                        >
                          重置
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
          当前已关闭业务 Mock，所有业务模块请求将指向 Go 后端目标地址（
          <code className="font-mono">{goApiTarget}</code>
          ），可随时重新打开上方 Mock 开关恢复离线模拟。
        </div>
      )}
    </div>
  );
}

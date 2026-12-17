import { useQueryClient } from "@tanstack/react-query";
import { RotateCcw, Server, ShieldCheck, UserCog } from "lucide-react";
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
  const moduleProviders = useRuntimeConfigStore((s) => s.moduleProviders);
  const goApiTarget = useRuntimeConfigStore((s) => s.goApiTarget);
  const setMockEnabled = useRuntimeConfigStore((s) => s.setMockEnabled);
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
    };
    showNotice(`已切换体验身份为：${labelMap[preset]}`);
  }

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
        >
          {notice}
        </div>
      )}

      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900">业务 Mock 数据开关</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                  mockEnabled
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : "bg-amber-50 text-amber-700 border-amber-200"
                }`}
              >
                {mockEnabled ? "Mock 已开启" : "已切换 Go 接口"}
              </span>
            </div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                认证模式：{env.authProvider === "go" ? "Go 接口" : "Mock"}
              </span>
              <span className="inline-flex items-center gap-1 font-mono">
                <Server className="h-3.5 w-3.5" />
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
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              mockEnabled ? "bg-blue-600" : "bg-slate-300"
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                mockEnabled ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        <div className="border-t border-slate-200 pt-3">
          <div className="text-xs font-medium text-slate-700 mb-2">分模块数据源策略</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {MODULE_LABELS.map((item) => {
              const current = moduleProviders[item.key];
              return (
                <div
                  key={item.key}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <div className="inline-flex rounded border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleModuleProviderChange(item.key, "mock")}
                      className={`rounded px-2 py-0.5 text-[11px] cursor-pointer ${
                        current === "mock"
                          ? "bg-blue-600 text-white font-medium"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Mock
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModuleProviderChange(item.key, "go")}
                      className={`rounded px-2 py-0.5 text-[11px] cursor-pointer ${
                        current === "go"
                          ? "bg-slate-800 text-white font-medium"
                          : "text-slate-600 hover:text-slate-900"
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
      </div>

      {mockEnabled ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetAllStores}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置全部 Mock 数据</span>
              </button>
              <button
                type="button"
                onClick={handleResetConfig}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <span>恢复默认环境配置</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-slate-500">
                <UserCog className="h-3.5 w-3.5" />
                当前身份：{user?.displayName || user?.username}（{user?.department || "默认部门"}）
              </span>
              <button
                type="button"
                onClick={() => handleSwitchIdentity("admin")}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                切为管理员
              </button>
              <button
                type="button"
                onClick={() => handleSwitchIdentity("reviewer")}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                切为跨部门审核员
              </button>
              <button
                type="button"
                onClick={() => handleSwitchIdentity("translator")}
                className="rounded-md border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                切为普通译员
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-slate-800">
                  Mock 感知延迟（聚合/取消聚合 loading）
                </div>
                <div className="text-[11px] text-slate-500">
                  仅影响词条管理聚合切换的骨架屏/Impact Frame 时长，便于验证 loading
                  场景；业务模块只读消费。
                </div>
              </div>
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
                <button
                  type="button"
                  onClick={() => {
                    resetAggregateSwitchDelayMs();
                    setAggregateDelayMsState(DEFAULT_AGGREGATE_SWITCH_DELAY_MS);
                    showNotice(`聚合加载时长已恢复默认 ${DEFAULT_AGGREGATE_SWITCH_DELAY_MS}ms`);
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  恢复默认
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="py-2.5 px-3">Mock 数据集</th>
                  <th className="py-2.5 px-3">所属模块</th>
                  <th className="py-2.5 px-3">存储 Key</th>
                  <th className="py-2.5 px-3">当前记录数</th>
                  <th className="py-2.5 px-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {stores.map((item) => (
                  <tr key={item.key} className="border-b border-slate-100">
                    <td className="py-2.5 px-3 font-medium text-slate-800">{item.label}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{item.module}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{item.key}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{item.itemCount}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleResetSingleStore(item.key, item.label)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        重置
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
          当前已关闭业务 Mock，所有业务模块请求将指向 Go 后端目标地址（
          <code className="font-mono">{goApiTarget}</code>
          ），可随时重新打开上方 Mock 开关恢复离线模拟。
        </div>
      )}
    </div>
  );
}

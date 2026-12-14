export type ConfigTabId = "tasks" | "users" | "roles" | "dictionaries";

export interface ConfigTabSummary {
  id: ConfigTabId;
  label: string;
  count: number;
}

export interface ConfigSummary {
  taskCount: number;
  userCount: number;
  roleCount: number;
  dictionaryCount: number;
  tabs: readonly ConfigTabSummary[];
}

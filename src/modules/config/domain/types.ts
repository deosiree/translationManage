export type ConfigTabId = "tasks" | "users" | "roles" | "dictionaries" | "environment";

export interface ConfigTabSummary {
  id: ConfigTabId;
  label: string;
  count?: number;
}

export interface ConfigSummary {
  taskCount: number;
  userCount: number;
  roleCount: number;
  dictionaryCount: number;
  tabs: readonly ConfigTabSummary[];
}

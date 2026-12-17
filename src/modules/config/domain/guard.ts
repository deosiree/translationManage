export interface ConfigGuard {
  isDirty: boolean;
  save: () => boolean | Promise<boolean>;
}

export interface GuardedAction {
  kind: "open" | "back" | "tab" | "tree";
  run: () => void;
}

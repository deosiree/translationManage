export const ENTRY_LANGUAGE_KEYS = ["english", "russian", "spanish", "french", "chinese"] as const;

export type EntryLanguageKey = (typeof ENTRY_LANGUAGE_KEYS)[number];

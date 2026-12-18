import { z } from "zod";

export const GLOSSARY_LANGUAGE_KEYS = [
  "english",
  "russian",
  "spanish",
  "french",
  "chinese",
] as const;

export const GlossaryLanguageKeySchema = z.enum(GLOSSARY_LANGUAGE_KEYS);
export type GlossaryLanguageKey = z.infer<typeof GlossaryLanguageKeySchema>;

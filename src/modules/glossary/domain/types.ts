export interface GlossaryItem {
  id: string;
  term: string;
  enUS: string;
  jaJP: string;
  category: string;
  status: "approved" | "draft";
  referenceCount: number;
  formatIssue?: string;
}

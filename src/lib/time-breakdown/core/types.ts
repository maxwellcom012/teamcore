import type { ActionCategory } from "./action-catalog";

export type Half = 1 | 2;

export interface ActionRow {
  action_key: string;
  action_label: string;
  category: ActionCategory;
  total_count: number;
  good_count: number;
  bad_count: number;
  timestamps_seconds: number[];
}

export interface ParseResult {
  half: Half;
  rows: ActionRow[];
  warnings: string[];
  unknownActions: string[];
  sourceFilename: string;
}

export interface StoredActionRow extends ActionRow {
  id: string;
  match_id: string;
  half: Half;
  source_filename: string | null;
  uploaded_at: string;
}

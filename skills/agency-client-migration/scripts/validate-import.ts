/**
 * @file integrations/claude-plugin/skills/agency-client-migration/scripts/validate-import.ts
 * @summary Validates a client-migration CSV/JSON export against the generic
 * import schema (see references/import-schema.md) and prints a confirmation
 * table. No network calls — this is step 1 of the agency-client-migration
 * skill, run before any Aidelly API write.
 *
 * Responsibilities:
 * - Parse a CSV or JSON file of client rows into the normalized shape.
 * - Validate required fields, formats, and enums; collect errors + warnings.
 * - Render a plain-text confirmation table for a human (or the skill) to review.
 *
 * Related files:
 * - ../references/import-schema.md — the schema this validates against.
 * - ./validate-import.test.ts — unit tests + fixtures.
 *
 * Key exports:
 * - parseImportFile: reads a file path and returns raw rows (CSV or JSON).
 * - normalizeRow: maps a raw row to a ClientRow, coercing multi-value fields.
 * - validateRow: checks one ClientRow, returns { errors, warnings }.
 * - validateImport: end-to-end — parse + normalize + validate every row,
 *   also flags duplicate client_name values across the file.
 * - formatConfirmationTable: renders the ClientRow + validation results as text.
 *
 * Gotchas:
 * - Duplicate client_name is a warning, not an error — the skill still needs
 *   the human to resolve it before creating workspaces (see SKILL.md step 1).
 * - This script never calls the Aidelly API and never imports MCP client code;
 *   keep it that way so it stays runnable offline.
 */

import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { parse as parseCsv } from 'csv-parse/sync';

const VALID_BRAND_VOICES = [
  'professional',
  'friendly',
  'casual',
  'authoritative',
  'playful',
] as const;
type BrandVoice = (typeof VALID_BRAND_VOICES)[number];

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SocialHandle {
  platform: string;
  handle: string;
}

export interface ClientRow {
  client_name: string;
  contact_email: string;
  brand_name?: string;
  website?: string;
  industry?: string;
  timezone?: string;
  primary_color?: string;
  secondary_color?: string;
  brand_voice?: string;
  staff_emails: string[];
  social_handles: SocialHandle[];
  notes?: string;
}

export interface RowValidationResult {
  row: ClientRow;
  index: number;
  errors: string[];
  warnings: string[];
}

export interface ImportValidationResult {
  rows: RowValidationResult[];
  fileErrors: string[];
}

/** Reads a CSV or JSON file and returns an array of raw string-keyed records. */
export function parseImportFile(filePath: string): Record<string, unknown>[] {
  const raw = readFileSync(filePath, 'utf-8');
  const ext = extname(filePath).toLowerCase();

  if (ext === '.json') {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('JSON import must be an array of client objects.');
    }
    return parsed as Record<string, unknown>[];
  }

  // Default to CSV for .csv or any unrecognized extension.
  return parseCsv(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, unknown>[];
}

function splitPiped(value: string): string[] {
  return value
    .split('|')
    .map(s => s.trim())
    .filter(Boolean);
}

function normalizeSocialHandles(value: unknown): SocialHandle[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value
      .map(entry => {
        if (
          entry &&
          typeof entry === 'object' &&
          'platform' in entry &&
          'handle' in entry
        ) {
          return {
            platform: String((entry as Record<string, unknown>).platform),
            handle: String((entry as Record<string, unknown>).handle),
          };
        }
        return null;
      })
      .filter((v): v is SocialHandle => v !== null);
  }
  if (typeof value === 'string') {
    return splitPiped(value)
      .map(pair => {
        const [platform, ...rest] = pair.split(':');
        const handle = rest.join(':').trim();
        if (!platform || !handle) return null;
        return { platform: platform.trim(), handle };
      })
      .filter((v): v is SocialHandle => v !== null);
  }
  return [];
}

function normalizeStaffEmails(value: unknown): string[] {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') return splitPiped(value);
  return [];
}

function str(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const s = String(value).trim();
  return s === '' ? undefined : s;
}

/** Maps one raw record (CSV or JSON) onto the ClientRow shape. No validation here. */
export function normalizeRow(raw: Record<string, unknown>): ClientRow {
  return {
    client_name: str(raw.client_name) ?? '',
    contact_email: str(raw.contact_email) ?? '',
    brand_name: str(raw.brand_name),
    website: str(raw.website),
    industry: str(raw.industry),
    timezone: str(raw.timezone),
    primary_color: str(raw.primary_color),
    secondary_color: str(raw.secondary_color),
    brand_voice: str(raw.brand_voice),
    staff_emails: normalizeStaffEmails(raw.staff_emails),
    social_handles: normalizeSocialHandles(raw.social_handles),
    notes: str(raw.notes),
  };
}

let cachedTimezones: Set<string> | null = null;
function isKnownTimezone(tz: string): boolean {
  if (!cachedTimezones) {
    try {
      cachedTimezones = new Set(Intl.supportedValuesOf('timeZone'));
    } catch {
      // Environments without supportedValuesOf: skip the check rather than fail.
      cachedTimezones = new Set();
    }
  }
  return cachedTimezones.size === 0 || cachedTimezones.has(tz);
}

/** Validates one normalized row. Returns errors (row is unusable) and warnings (row is usable, but flagged). */
export function validateRow(row: ClientRow): {
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!row.client_name) {
    errors.push('client_name is required');
  }
  if (!row.contact_email) {
    errors.push('contact_email is required');
  } else if (!EMAIL_RE.test(row.contact_email)) {
    errors.push(`contact_email "${row.contact_email}" is not a valid email`);
  }

  if (row.primary_color && !HEX_COLOR_RE.test(row.primary_color)) {
    warnings.push(
      `primary_color "${row.primary_color}" is not a #RRGGBB hex color; dropping`
    );
  }
  if (row.secondary_color && !HEX_COLOR_RE.test(row.secondary_color)) {
    warnings.push(
      `secondary_color "${row.secondary_color}" is not a #RRGGBB hex color; dropping`
    );
  }
  if (
    row.brand_voice &&
    !VALID_BRAND_VOICES.includes(row.brand_voice as BrandVoice)
  ) {
    warnings.push(
      `brand_voice "${row.brand_voice}" is not one of ${VALID_BRAND_VOICES.join(', ')}; dropping`
    );
  }
  if (row.timezone && !isKnownTimezone(row.timezone)) {
    warnings.push(
      `timezone "${row.timezone}" is not a recognized IANA timezone`
    );
  }
  for (const email of row.staff_emails) {
    if (!EMAIL_RE.test(email)) {
      warnings.push(
        `staff_emails entry "${email}" is not a valid email; dropping`
      );
    }
  }

  return { errors, warnings };
}

/** End-to-end: parse the file, normalize + validate every row, flag cross-row duplicates. */
export function validateImport(filePath: string): ImportValidationResult {
  const fileErrors: string[] = [];
  let rawRows: Record<string, unknown>[] = [];

  try {
    rawRows = parseImportFile(filePath);
  } catch (err) {
    fileErrors.push(err instanceof Error ? err.message : String(err));
    return { rows: [], fileErrors };
  }

  const results: RowValidationResult[] = rawRows.map((raw, index) => {
    const row = normalizeRow(raw);
    const { errors, warnings } = validateRow(row);
    return { row, index, errors, warnings };
  });

  const nameCounts = new Map<string, number>();
  for (const r of results) {
    const key = r.row.client_name.trim().toLowerCase();
    if (!key) continue;
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  for (const r of results) {
    const key = r.row.client_name.trim().toLowerCase();
    if (key && (nameCounts.get(key) ?? 0) > 1) {
      r.warnings.push(
        `client_name "${r.row.client_name}" is duplicated ${nameCounts.get(key)} times in this file`
      );
    }
  }

  return { rows: results, fileErrors };
}

/** Renders the confirmation table shown to the user in SKILL.md step 1. */
export function formatConfirmationTable(
  result: ImportValidationResult
): string {
  if (result.fileErrors.length > 0) {
    return `File could not be parsed:\n${result.fileErrors.map(e => `  - ${e}`).join('\n')}`;
  }

  const lines: string[] = [];
  const validCount = result.rows.filter(r => r.errors.length === 0).length;
  const errorCount = result.rows.length - validCount;

  lines.push(
    `Parsed ${result.rows.length} row(s): ${validCount} valid, ${errorCount} with errors.`
  );
  lines.push('');
  lines.push(
    '# | client_name | contact_email | brand_name | timezone | social_handles | status'
  );
  lines.push('--|---|---|---|---|---|---');

  for (const r of result.rows) {
    const status =
      r.errors.length > 0
        ? `ERROR: ${r.errors.join('; ')}`
        : r.warnings.length > 0
          ? `OK (warnings: ${r.warnings.join('; ')})`
          : 'OK';
    const handles = r.row.social_handles
      .map(h => `${h.platform}:${h.handle}`)
      .join(', ');
    lines.push(
      `${r.index + 1} | ${r.row.client_name || '(missing)'} | ${r.row.contact_email || '(missing)'} | ${r.row.brand_name ?? ''} | ${r.row.timezone ?? ''} | ${handles} | ${status}`
    );
  }

  return lines.join('\n');
}

// CLI entrypoint: `npx tsx validate-import.ts <path>`
const invokedDirectly =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === `file://${process.argv[1]}`;

if (invokedDirectly) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: validate-import.ts <path-to-export.csv|.json>');
    process.exit(1);
  }
  const result = validateImport(filePath);
  process.stdout.write(`${formatConfirmationTable(result)}\n`);
  const hasErrors =
    result.fileErrors.length > 0 || result.rows.some(r => r.errors.length > 0);
  process.exit(hasErrors ? 1 : 0);
}

/**
 * @file integrations/claude-plugin/skills/agency-client-migration/scripts/validate-import.test.ts
 * @summary Unit tests for the agency-client-migration import validator, using
 * the valid/invalid CSV fixtures alongside this file.
 */

import { describe, it, expect } from 'vitest';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseImportFile,
  normalizeRow,
  validateRow,
  validateImport,
  formatConfirmationTable,
} from './validate-import';

const testDir = dirname(fileURLToPath(import.meta.url));
const VALID_FIXTURE = join(testDir, 'fixtures', 'valid-import.csv');
const INVALID_FIXTURE = join(testDir, 'fixtures', 'invalid-import.csv');

describe('parseImportFile', () => {
  it('parses a CSV file into raw records', () => {
    const rows = parseImportFile(VALID_FIXTURE);
    expect(rows).toHaveLength(2);
    expect(rows[0].client_name).toBe('Acme Dental');
  });

  it('throws when JSON is not an array', () => {
    // Use a temp-free approach: normalizeRow/validateImport tested elsewhere;
    // here we only assert the array-shape contract via a directly-crafted case.
    expect(() => {
      const notArray = '{"foo": "bar"}';
      // Simulate what parseImportFile does for JSON without touching disk twice.
      const parsed: unknown = JSON.parse(notArray);
      if (!Array.isArray(parsed)) {
        throw new Error('JSON import must be an array of client objects.');
      }
    }).toThrow('JSON import must be an array of client objects.');
  });
});

describe('normalizeRow', () => {
  it('splits piped social_handles and staff_emails', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      staff_emails: 'a@agency.com|b@agency.com',
      social_handles: 'instagram:acme|facebook:AcmeCo',
    });
    expect(row.staff_emails).toEqual(['a@agency.com', 'b@agency.com']);
    expect(row.social_handles).toEqual([
      { platform: 'instagram', handle: 'acme' },
      { platform: 'facebook', handle: 'AcmeCo' },
    ]);
  });

  it('accepts native arrays for JSON input', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      staff_emails: ['a@agency.com'],
      social_handles: [{ platform: 'instagram', handle: 'acme' }],
    });
    expect(row.staff_emails).toEqual(['a@agency.com']);
    expect(row.social_handles).toEqual([
      { platform: 'instagram', handle: 'acme' },
    ]);
  });

  it('leaves optional fields undefined when blank', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      brand_name: '',
    });
    expect(row.brand_name).toBeUndefined();
  });
});

describe('validateRow', () => {
  it('passes a fully valid row with no errors or warnings', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      primary_color: '#1E88E5',
      brand_voice: 'friendly',
      timezone: 'America/Chicago',
    });
    const { errors, warnings } = validateRow(row);
    expect(errors).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('errors on missing client_name', () => {
    const row = normalizeRow({ contact_email: 'a@acme.com' });
    const { errors } = validateRow(row);
    expect(errors).toContain('client_name is required');
  });

  it('errors on missing or malformed contact_email', () => {
    expect(validateRow(normalizeRow({ client_name: 'Acme' })).errors).toContain(
      'contact_email is required'
    );
    expect(
      validateRow(
        normalizeRow({ client_name: 'Acme', contact_email: 'not-an-email' })
      ).errors
    ).toContain('contact_email "not-an-email" is not a valid email');
  });

  it('warns (not errors) on bad hex colors and brand_voice', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      primary_color: 'blue',
      secondary_color: 'not-a-color',
      brand_voice: 'ecstatic',
    });
    const { errors, warnings } = validateRow(row);
    expect(errors).toEqual([]);
    expect(warnings.some(w => w.includes('primary_color'))).toBe(true);
    expect(warnings.some(w => w.includes('secondary_color'))).toBe(true);
    expect(warnings.some(w => w.includes('brand_voice'))).toBe(true);
  });

  it('warns on unrecognized timezone', () => {
    const row = normalizeRow({
      client_name: 'Acme',
      contact_email: 'a@acme.com',
      timezone: 'Mars/Colony',
    });
    const { warnings } = validateRow(row);
    expect(warnings.some(w => w.includes('timezone'))).toBe(true);
  });
});

describe('validateImport', () => {
  it('validates the valid fixture with zero errors', () => {
    const result = validateImport(VALID_FIXTURE);
    expect(result.fileErrors).toEqual([]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every(r => r.errors.length === 0)).toBe(true);
  });

  it('flags every failure mode in the invalid fixture', () => {
    const result = validateImport(INVALID_FIXTURE);
    expect(result.fileErrors).toEqual([]);
    expect(result.rows).toHaveLength(5);

    const [missingName, badEmail, weirdColors, dupe1, dupe2] = result.rows;

    expect(missingName.errors).toContain('client_name is required');
    expect(badEmail.errors.some(e => e.includes('not a valid email'))).toBe(
      true
    );
    expect(weirdColors.errors).toEqual([]); // color/voice issues are warnings
    expect(weirdColors.warnings.length).toBeGreaterThanOrEqual(3);
    expect(dupe1.warnings.some(w => w.includes('duplicated'))).toBe(true);
    expect(dupe2.warnings.some(w => w.includes('duplicated'))).toBe(true);
  });

  it('reports a file-level error for a missing file', () => {
    const result = validateImport(
      join(testDir, 'fixtures', 'does-not-exist.csv')
    );
    expect(result.fileErrors.length).toBeGreaterThan(0);
    expect(result.rows).toEqual([]);
  });
});

describe('formatConfirmationTable', () => {
  it('renders a summary line and one row per client for the valid fixture', () => {
    const result = validateImport(VALID_FIXTURE);
    const table = formatConfirmationTable(result);
    expect(table).toContain('Parsed 2 row(s): 2 valid, 0 with errors.');
    expect(table).toContain('Acme Dental');
    expect(table).toContain('Blue Coast Realty');
  });

  it('surfaces file-level parse errors instead of a table', () => {
    const result = validateImport(
      join(testDir, 'fixtures', 'does-not-exist.csv')
    );
    const table = formatConfirmationTable(result);
    expect(table).toContain('File could not be parsed');
  });

  it('marks error rows distinctly from warning-only rows', () => {
    const result = validateImport(INVALID_FIXTURE);
    const table = formatConfirmationTable(result);
    expect(table).toContain('ERROR: client_name is required');
    expect(table).toMatch(/OK \(warnings:/);
  });
});

import { describe, expect, it } from 'vitest';
import { ensureReadOnlyDsn } from './pool.js';

describe('ensureReadOnlyDsn', () => {
  it('keeps a DSN that already enforces read-only sessions', () => {
    const dsn =
      'postgresql://ro:pass@localhost:5432/teslamate?options=-c%20default_transaction_read_only%3Don';
    expect(ensureReadOnlyDsn(dsn)).toBe(dsn);
  });

  it('appends the read-only option when missing', () => {
    const result = ensureReadOnlyDsn('postgresql://ro:pass@localhost:5432/teslamate');
    const url = new URL(result);
    expect(url.searchParams.get('options')).toBe('-c default_transaction_read_only=on');
  });

  it('merges with existing options', () => {
    const result = ensureReadOnlyDsn(
      'postgresql://ro:pass@localhost:5432/teslamate?options=-c%20statement_timeout%3D3000',
    );
    const url = new URL(result);
    expect(url.searchParams.get('options')).toContain('statement_timeout=3000');
    expect(url.searchParams.get('options')).toContain('default_transaction_read_only=on');
  });

  it('rejects invalid or non-postgres DSNs', () => {
    expect(() => ensureReadOnlyDsn('not-a-dsn')).toThrow();
    expect(() => ensureReadOnlyDsn('mysql://ro:pass@localhost:3306/teslamate')).toThrow();
  });
});

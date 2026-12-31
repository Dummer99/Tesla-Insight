import { describe, expect, it } from 'vitest';
import { AppError } from '../../common/errors/index.js';
import { readOnlyQuery } from './read-only-query.js';
import { loadSql } from './sql-loader.js';
import {
  assertParamBinding,
  assertReadOnlySql,
  assertRowLimit,
  assertScope,
  collectPlaceholders,
  stripSqlComments,
} from './sql-guard.js';

function expectGuardError(fn: () => unknown): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('QUERY_GUARD_VIOLATION');
    return;
  }
  throw new Error('预期抛出 QUERY_GUARD_VIOLATION');
}

const WINDOW = {
  from: new Date('2026-12-17T00:00:00Z'),
  to: new Date('2026-12-30T00:00:00Z'),
};

describe('assertReadOnlySql', () => {
  it('accepts the baseline drive-list.sql query', () => {
    const sql = loadSql('drive/drive-list.sql');
    expect(() => assertReadOnlySql(sql)).not.toThrow();
  });

  it('rejects non-SELECT statements', () => {
    expectGuardError(() => assertReadOnlySql('UPDATE drives SET distance = 0'));
    expectGuardError(() => assertReadOnlySql('DELETE FROM drives'));
    expectGuardError(() => assertReadOnlySql('DROP TABLE drives'));
  });

  it('rejects DML hiding behind CTE', () => {
    expectGuardError(() =>
      assertReadOnlySql('WITH x AS (DELETE FROM drives RETURNING id) SELECT id FROM x'),
    );
  });

  it('rejects multiple statements', () => {
    expectGuardError(() => assertReadOnlySql('SELECT 1; SELECT 2'));
  });

  it('ignores banned keywords inside comments', () => {
    expect(() => assertReadOnlySql('SELECT 1 AS one -- DELETE FROM drives')).not.toThrow();
    expect(() => assertReadOnlySql('/* UPDATE drives */ SELECT 1 AS one')).not.toThrow();
  });

  it('rejects SELECT * and alias.*', () => {
    expectGuardError(() => assertReadOnlySql('SELECT * FROM drives WHERE car_id = $1'));
    expectGuardError(() => assertReadOnlySql('SELECT d.* FROM drives d WHERE d.car_id = $1'));
  });

  it('allows count(*)', () => {
    expect(() =>
      assertReadOnlySql('SELECT count(*) AS total FROM drives WHERE car_id = $1'),
    ).not.toThrow();
  });

  it('rejects private schema access', () => {
    expectGuardError(() => assertReadOnlySql('SELECT id FROM private.tokens WHERE id = $1'));
  });

  it('rejects locking clauses and SELECT INTO', () => {
    expectGuardError(() => assertReadOnlySql('SELECT id FROM drives WHERE car_id = $1 FOR UPDATE'));
    expectGuardError(() => assertReadOnlySql('SELECT id INTO tmp FROM drives WHERE car_id = $1'));
  });

  it('rejects template interpolation', () => {
    expectGuardError(() => assertReadOnlySql('SELECT id FROM drives WHERE car_id = ${carId}'));
  });
});

describe('assertScope', () => {
  const positionsSql =
    'SELECT date, speed FROM positions WHERE car_id = $1 AND date >= $2 AND date < $3';

  it('requires carId to be a positive integer', () => {
    expectGuardError(() => assertScope(positionsSql, { carId: 0, ...WINDOW }));
    expectGuardError(() => assertScope(positionsSql, { carId: 1.5, ...WINDOW }));
  });

  it('requires a time window or key scope for positions/charges/states', () => {
    const sql = 'SELECT date FROM positions WHERE car_id = $1';
    expectGuardError(() => assertScope(sql, { carId: 1 }));
    expect(() => assertScope(sql, { carId: 1, ...WINDOW })).not.toThrow();
    expect(() => assertScope(sql, { carId: 1, driveId: 42 })).not.toThrow();
    expect(() => assertScope(sql, { carId: 1, chargingProcessIds: [1, 2] })).not.toThrow();
  });

  it('rejects partial time windows', () => {
    expectGuardError(() => assertScope(positionsSql, { carId: 1, from: WINDOW.from }));
  });

  it('rejects from > to with INVALID_RANGE', () => {
    try {
      assertScope(positionsSql, { carId: 1, from: WINDOW.to, to: WINDOW.from });
      throw new Error('预期抛出 INVALID_RANGE');
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('INVALID_RANGE');
      expect((error as AppError).httpStatus).toBe(400);
    }
  });

  it('requires car_id filter in SQL for time-series tables', () => {
    const sql = 'SELECT date FROM positions WHERE date >= $1 AND date < $2';
    expectGuardError(() => assertScope(sql, { carId: 1, ...WINDOW }));
  });

  it('allows charges-only queries with a chargingProcessId key scope (charges has no car_id column)', () => {
    const sql = 'SELECT date, charger_power FROM charges WHERE charging_process_id = $1';
    expect(() => assertScope(sql, { carId: 1, chargingProcessId: 5 })).not.toThrow();
  });

  it('accepts the baseline drive-list.sql scope', () => {
    expect(() =>
      assertScope(loadSql('drive/drive-list.sql'), { carId: 1, ...WINDOW }),
    ).not.toThrow();
  });
});

describe('assertParamBinding', () => {
  it('accepts contiguous placeholders matching params', () => {
    expect(() => assertParamBinding('SELECT $1, $2, $1', [1, 2])).not.toThrow();
    expect(() => assertParamBinding('SELECT 1', [])).not.toThrow();
  });

  it('rejects mismatched count or gaps', () => {
    expectGuardError(() => assertParamBinding('SELECT $1, $2', [1]));
    expectGuardError(() => assertParamBinding('SELECT $1, $3', [1, 2, 3]));
  });

  it('collects placeholders in order', () => {
    expect(collectPlaceholders('SELECT $2, $1, $2')).toEqual([1, 2]);
  });
});

describe('assertRowLimit', () => {
  it('enforces 1..5000', () => {
    expect(() => assertRowLimit(5000)).not.toThrow();
    expectGuardError(() => assertRowLimit(5001));
    expectGuardError(() => assertRowLimit(0));
  });
});

describe('stripSqlComments', () => {
  it('removes line and block comments', () => {
    expect(stripSqlComments('SELECT 1 -- comment\n/* block */ FROM t')).toBe(
      'SELECT 1  \n  FROM t',
    );
  });
});

describe('readOnlyQuery', () => {
  it('runs guards before touching the connection pool', async () => {
    await expect(readOnlyQuery('DELETE FROM drives', [], { carId: 1 })).rejects.toMatchObject({
      code: 'QUERY_GUARD_VIOLATION',
    });
    await expect(
      readOnlyQuery('SELECT date FROM positions WHERE car_id = $1', [1], { carId: 1 }),
    ).rejects.toMatchObject({ code: 'QUERY_GUARD_VIOLATION' });
  });
});

describe('loadSql', () => {
  it('loads baseline query and rejects traversal', () => {
    expect(loadSql('drive/drive-list.sql')).toContain('FROM drives d');
    expect(() => loadSql('../secret.sql')).toThrow();
  });
});

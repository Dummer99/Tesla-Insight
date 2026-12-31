import { toUtcTimestamp } from '../../common/utils/index.js';
import { logger } from '../../infra/logger/index.js';
import { getPrisma } from '../../infra/prisma/index.js';
import { loadSql, readOnlyQuery } from '../../infra/teslamate/index.js';
import type {
  DataQualityChargesRow,
  DataQualityCountsRow,
  DataQualityFieldsRow,
  TeslaMateMetaRow,
} from './setting.types.js';

export async function selectDataQualityCounts(
  carId: number,
  from: Date,
  to: Date,
): Promise<DataQualityCountsRow | null> {
  const rows = await readOnlyQuery<DataQualityCountsRow>(
    loadSql('setting/data-quality-counts.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectDataQualityFields(
  carId: number,
  from: Date,
  to: Date,
): Promise<DataQualityFieldsRow | null> {
  const rows = await readOnlyQuery<DataQualityFieldsRow>(
    loadSql('setting/data-quality-fields.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'report', maxRows: 1 },
  );
  return rows[0] ?? null;
}

export async function selectDataQualityCharges(
  carId: number,
  from: Date,
  to: Date,
): Promise<DataQualityChargesRow> {
  const rows = await readOnlyQuery<DataQualityChargesRow>(
    loadSql('setting/data-quality-charges.sql'),
    [carId, toUtcTimestamp(from), toUtcTimestamp(to)],
    { carId, from, to },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? { ongoing_processes: 0, total_processes: 0, total_charges: 0 };
}

/** 中文版扩展元信息表可能不存在（原版 TeslaMate）；缺失时降级返回 null */
export async function selectTeslaMateMeta(): Promise<TeslaMateMetaRow | null> {
  try {
    const rows = await readOnlyQuery<TeslaMateMetaRow>(
      loadSql('setting/teslamate-meta.sql'),
      [],
      { carId: 1 },
      { kind: 'interactive', maxRows: 1 },
    );
    return rows[0] ?? null;
  } catch (error) {
    logger.warn({ err: error }, 'teslamate meta unavailable, falling back to null');
    return null;
  }
}

export interface DbProbeRow {
  version: string;
}

/** 探活：TeslaMate 只读库（走只读连接池 + SQL 守卫） */
export async function probeTeslaMateDb(): Promise<DbProbeRow | null> {
  const rows = await readOnlyQuery<DbProbeRow>(
    loadSql('setting/db-probe.sql'),
    [],
    { carId: 1 },
    { kind: 'interactive', maxRows: 1 },
  );
  return rows[0] ?? null;
}

/** 探活：应用库（DATABASE_URL，app schema 读写连接） */
export async function probeAppDb(): Promise<DbProbeRow | null> {
  const rows = await getPrisma().$queryRaw<DbProbeRow[]>`SELECT version() AS version`;
  return rows[0] ?? null;
}

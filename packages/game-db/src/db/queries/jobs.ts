import type { Sqlite } from '../sqlite';
import type { JobRecord } from '../types';
import type { ClassWeaponFacts } from '../../domain/classWeapons';
import { rowToJob, type JobRow } from './shared/rowMappers';

export function upsertJobs(sql: Sqlite, jobs: JobRecord[]): number {
  sql.transaction(() => {
    for (const j of jobs) {
      sql.exec(
        `INSERT INTO jobs (id, name, base_job_id) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name        = excluded.name,
           base_job_id = excluded.base_job_id`,
        [j.id, j.name, j.baseJobId],
      );
    }
  });
  return jobs.length;
}

export function getJob(sql: Sqlite, id: number): JobRecord | null {
  const row = sql.selectObject<JobRow>('SELECT * FROM jobs WHERE id = ?', [id]);
  return row ? rowToJob(row) : null;
}

export function listJobs(sql: Sqlite): JobRecord[] {
  return sql.selectObjects<JobRow>('SELECT * FROM jobs ORDER BY id ASC').map(rowToJob);
}

/** Everything `weaponTypesForJob` needs, small enough to fetch once and cache. */
export function getClassWeaponFacts(sql: Sqlite): ClassWeaponFacts {
  const skillWeapons = sql
    .selectObjects<{ job_id: number; required_weapon: string }>(
      `SELECT DISTINCT job_id, required_weapon FROM skills
       WHERE required_weapon IS NOT NULL AND job_id IS NOT NULL`,
    )
    .map((r) => ({ jobId: Number(r.job_id), code: Number.parseInt(String(r.required_weapon), 10) }))
    .filter((r) => Number.isFinite(r.code));
  const weaponJobs = sql
    .selectObjects<{ equip_type: string; required_job: number | null }>(
      `SELECT DISTINCT equip_type, required_job FROM equips
       WHERE equip_type IS NOT NULL AND equip_type <> 'cash-weapon' AND COALESCE(cash, 0) = 0`,
    )
    .map((r) => ({
      equipType: String(r.equip_type),
      requiredJob: r.required_job == null ? null : Number(r.required_job),
    }));
  return { skillWeapons, weaponJobs };
}

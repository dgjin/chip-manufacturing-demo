const BASELINE_VERSION = 1;

/**
 * version 1 是初始建表基线；之后的结构变更只往这里追加。
 * 迁移可以是一组 SQL statements，也可以是一个带事务外 DDL 的 up(pool) 函数。
 */
const MIGRATIONS = [
  {
    version: 3,
    name: 'distributed_rate_limit_table',
    statements: [
      `CREATE TABLE IF NOT EXISTS learning_rate_limits (
        bucket_key VARCHAR(200) PRIMARY KEY,
        count INT NOT NULL,
        window_start DATETIME(3) NOT NULL,
        expires_at DATETIME(3) NOT NULL,
        INDEX idx_rate_limits_expires (expires_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
    ],
  },
  {
    version: 2,
    name: 'durable_job_heartbeat',
    up: async (pool) => {
      const [rows] = await pool.query(
        `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'learning_generation_jobs'
           AND COLUMN_NAME = 'heartbeat_at'`
      );
      if (Number(rows[0]?.count || 0) === 0) {
        await pool.query(
          'ALTER TABLE learning_generation_jobs ADD COLUMN heartbeat_at DATETIME(3) NULL'
        );
      }
    },
  },
];

function validDefinition(migration) {
  const hasStatements =
    Array.isArray(migration.statements) &&
    migration.statements.length > 0 &&
    migration.statements.every((statement) => typeof statement === 'string');
  return hasStatements || typeof migration.up === 'function';
}

export function validateMigrations(list) {
  const seen = new Set();
  for (const migration of list) {
    if (
      !migration ||
      !Number.isInteger(migration.version) ||
      migration.version <= BASELINE_VERSION ||
      !migration.name ||
      !validDefinition(migration)
    ) {
      throw new Error('Invalid migration definition');
    }
    if (seen.has(migration.version)) {
      throw new Error(`Duplicate migration version: ${migration.version}`);
    }
    seen.add(migration.version);
  }
  return [...list].sort((a, b) => a.version - b.version);
}

export async function runMigrations(pool, migrations = MIGRATIONS) {
  const ordered = validateMigrations(migrations);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INT PRIMARY KEY,
      name VARCHAR(200) NOT NULL,
      applied_at DATETIME(3) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(
    `INSERT IGNORE INTO schema_migrations (version, name, applied_at)
     VALUES (?, ?, ?)`,
    [BASELINE_VERSION, 'baseline: initial schema', new Date()]
  );
  const [rows] = await pool.query('SELECT version FROM schema_migrations');
  const applied = new Set(rows.map((row) => Number(row.version)));
  for (const migration of ordered) {
    if (applied.has(migration.version)) continue;
    if (typeof migration.up === 'function') {
      await migration.up(pool);
    } else {
      for (const statement of migration.statements) {
        await pool.query(statement);
      }
    }
    await pool.execute(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [migration.version, migration.name, new Date()]
    );
    applied.add(migration.version);
  }
  return [...applied].sort((a, b) => a - b);
}

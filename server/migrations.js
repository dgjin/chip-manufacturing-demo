const BASELINE_VERSION = 1;

/**
 * 当前数据库结构是基线（version 1），由 initializeDatabase 里的建表和 ensureColumn 完成。
 * 以后新增结构变更请往这里追加，不要继续在 initializeDatabase 里堆 ensureColumn。
 */
const MIGRATIONS = [
  // {
  //   version: 2,
  //   name: 'example_change',
  //   statements: ['ALTER TABLE learning_lessons ADD COLUMN example_column INT NULL'],
  // },
];

export function validateMigrations(list) {
  const seen = new Set();
  for (const migration of list) {
    if (
      !migration ||
      !Number.isInteger(migration.version) ||
      migration.version <= BASELINE_VERSION ||
      !migration.name ||
      !Array.isArray(migration.statements) ||
      migration.statements.length === 0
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
    for (const statement of migration.statements) {
      await pool.query(statement);
    }
    await pool.execute(
      `INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)`,
      [migration.version, migration.name, new Date()]
    );
    applied.add(migration.version);
  }
  return [...applied].sort((a, b) => a - b);
}

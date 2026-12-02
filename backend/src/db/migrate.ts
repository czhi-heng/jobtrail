import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { env } from '../config/env';
import { SKILL_DICTIONARY } from '../modules/skills/skills.dictionary';

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

/**
 * Minimal, dependency-free migration runner:
 *  - applies every *.sql file in /migrations in filename order, once
 *  - records applied files in `schema_migrations`
 *  - syncs the skill dictionary into the `skills` table
 */
export async function migrate({ log = true } = {}): Promise<void> {
  const conn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    multipleStatements: true,
  });

  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    const [rows] = await conn.query<mysql.RowDataPacket[]>('SELECT filename FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.filename as string));

    const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      // MariaDB DDL auto-commits, so a failed migration must be fixed forward with a new file.
      await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
      if (log) console.log(`✔ applied ${file}`);
    }

    // Upsert the skill dictionary. Slugs are stable IDs; names/categories may be edited.
    const values = SKILL_DICTIONARY.map((s) => [s.slug, s.name, s.category]);
    await conn.query(
      `INSERT INTO skills (slug, name, category) VALUES ?
       ON DUPLICATE KEY UPDATE name = VALUES(name), category = VALUES(category)`,
      [values],
    );
    if (log) console.log(`✔ synced ${values.length} skills`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

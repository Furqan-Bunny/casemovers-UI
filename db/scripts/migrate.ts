// Applies db/migrations/*.sql in name order, once each, recording them in schema_migrations.
//   npm run db:migrate            (PGlite in db/.local, or DATABASE_URL if set)
//   npm run db:migrate -- --reset drops every table first (dummy data only — never on a database with real data)
import fs from 'node:fs';
import path from 'node:path';
import { connect } from './db.ts';

const dir = path.resolve(process.cwd(), 'db/migrations');
const reset = process.argv.includes('--reset');

const db = await connect();
console.log(`Database: ${db.label}`);
try {
  if (reset) {
    if (process.env.DATABASE_URL && process.env.ALLOW_RESET !== 'yes') {
      throw new Error('Refusing --reset on DATABASE_URL without ALLOW_RESET=yes');
    }
    await db.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('Reset: dropped all tables');
  }
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  let applied = 0;
  for (const f of files) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    await db.exec(`BEGIN;\n${sql}\nINSERT INTO schema_migrations (name) VALUES ('${f.replace(/'/g, "''")}');\nCOMMIT;`);
    console.log(`  applied ${f}`);
    applied++;
  }
  const { rows } = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'schema_migrations'`);
  console.log(`${applied ? `Applied ${applied} migration(s)` : 'Up to date'}. Tables: ${rows[0].n}`);
} finally {
  await db.close();
}

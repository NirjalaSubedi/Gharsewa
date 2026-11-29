import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../config/db.js';

const migrationUrl = new URL('./migrations/001_provider_citizenship.sql', import.meta.url);
const migration = await readFile(fileURLToPath(migrationUrl), 'utf8');
const client = await pool.connect();

try {
  await client.query('BEGIN');
  await client.query(migration);
  await client.query('COMMIT');
  console.log('Provider citizenship migration applied.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}

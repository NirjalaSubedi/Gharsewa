import '../config/loadEnv.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pool } from '../config/db.js';

const migrationFiles = [
  '001_provider_citizenship.sql',
  '002_admin_account_controls.sql',
  '003_profile_photo.sql',
  '004_provider_workflow.sql',
  '005_provider_service_price.sql',
  '006_remove_provider_availability.sql',
  '007_booking_reference_codes.sql',
  '008_provider_favorites.sql',
  '009_notifications.sql',
  '010_booking_service_address.sql',
  '011_provider_reports.sql',
  '012_password_reset_otp.sql',
  '013_first_login_tracking.sql'
];
const client = await pool.connect();

try {
  await client.query('BEGIN');
  for (const migrationFile of migrationFiles) {
    const migrationUrl = new URL(`./migrations/${migrationFile}`, import.meta.url);
    const migration = await readFile(fileURLToPath(migrationUrl), 'utf8');
    await client.query(migration);
  }
  await client.query('COMMIT');
  console.log('Database migrations applied.');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}

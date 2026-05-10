import { db } from '../lib/db';

async function main() {
  console.log('Modifying invitations table to allow null emails...');
  try {
    await db.query('ALTER TABLE invitations ALTER COLUMN email DROP NOT NULL');
    console.log('Successfully altered invitations table.');
  } catch (error) {
    console.error('Failed to alter table:', error);
  } finally {
    await db.end();
  }
}

main();

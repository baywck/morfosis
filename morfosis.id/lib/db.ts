import { Pool } from '@neondatabase/serverless';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not defined');
}

export const db = new Pool({
  connectionString: process.env.DATABASE_URL,
});

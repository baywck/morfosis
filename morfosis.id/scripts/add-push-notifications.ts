import fs from 'fs';
import path from 'path';

function loadEnv() {
    try {
        const envPath = path.resolve(process.cwd(), '.env.local');
        if (!fs.existsSync(envPath)) return;

        const envConfig = fs.readFileSync(envPath, 'utf8');
        envConfig.split('\n').forEach((line) => {
            const match = line.match(/^([^=]+)=(.*)$/);
            if (match) {
                const key = match[1].trim();
                const value = match[2].trim().replace(/^"|"$/g, '');
                if (!process.env[key]) {
                    process.env[key] = value;
                }
            }
        });
        console.log('.env.local loaded.');
    } catch (error) {
        console.warn('Failed to load .env.local manually:', error);
    }
}

async function main() {
    loadEnv();

    console.log('Starting push notifications migration...');
    const { db } = await import('../lib/db');

    try {
        // 1. Create push_tokens table
        await db.query(`
      CREATE TABLE IF NOT EXISTS push_tokens (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token TEXT NOT NULL UNIQUE,
        device_info TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
        console.log('push_tokens table created.');

        // 2. Create index on user_id for faster lookups
        await db.query(`
      CREATE INDEX IF NOT EXISTS idx_push_tokens_user ON push_tokens(user_id)
    `);
        console.log('push_tokens index created.');

        // 3. Add notifications_enabled column to users table
        await db.query(`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS notifications_enabled BOOLEAN DEFAULT true
    `);
        console.log('notifications_enabled column added to users table.');

        console.log('Push notifications migration completed successfully.');
    } catch (error) {
        console.error('Migration failed:', error);
    } finally {
        await db.end();
    }
}

main();

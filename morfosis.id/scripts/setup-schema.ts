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
  
  console.log('Starting schema migration...');
  const { db } = await import('../lib/db');

  try {
    // 1. Extensions
    await db.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
    console.log('Extensions enabled.');

    // 2. Types (safely)
    const createType = async (name: string, values: string) => {
       try {
         await db.query(`CREATE TYPE ${name} AS ENUM (${values})`);
       } catch (e: any) {
         // Ignore duplicate object error (code 42710)
         if (e.code !== '42710') console.log(`Note: Type ${name} might already exist or error:`, e.message);
       }
    };

    await createType('account_type', "'bank', 'cash', 'e-wallet', 'investment'");
    await createType('transaction_type', "'income', 'expense', 'transfer'");
    await createType('user_role', "'admin', 'member'");
    console.log('Types checked/created.');

    // 3. Tables

    // FAMILIES
    await db.query(`
      CREATE TABLE IF NOT EXISTS families (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(100) NOT NULL,
        subscription_plan VARCHAR(20) DEFAULT 'free',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // USERS (NextAuth compatible)
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255),
        email VARCHAR(255) UNIQUE NOT NULL,
        emailVerified TIMESTAMPTZ,
        image TEXT,
        password TEXT,
        role user_role DEFAULT 'member',
        family_id UUID REFERENCES families(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ACCOUNTS (NextAuth)
    await db.query(`
      CREATE TABLE IF NOT EXISTS accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        userId UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type VARCHAR(255) NOT NULL,
        provider VARCHAR(255) NOT NULL,
        providerAccountId VARCHAR(255) NOT NULL,
        refresh_token TEXT,
        access_token TEXT,
        expires_at BIGINT,
        token_type VARCHAR(255),
        scope TEXT,
        id_token TEXT,
        session_state TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(provider, providerAccountId)
      )
    `);

    // SESSIONS (NextAuth)
    await db.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        sessionToken VARCHAR(255) UNIQUE NOT NULL,
        userId UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // VERIFICATION TOKENS (NextAuth)
    await db.query(`
      CREATE TABLE IF NOT EXISTS verification_tokens (
        identifier TEXT NOT NULL,
        token TEXT NOT NULL,
        expires TIMESTAMPTZ NOT NULL,
        PRIMARY KEY (identifier, token)
      )
    `);

    // INVITATIONS (Custom)
    await db.query(`
        CREATE TABLE IF NOT EXISTS invitations (
            id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
            email VARCHAR(255) NOT NULL,
            token VARCHAR(255) UNIQUE NOT NULL,
            family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
            inviter_id UUID REFERENCES users(id) ON DELETE SET NULL,
            status VARCHAR(50) DEFAULT 'pending',
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    `);

    // CATEGORIES
    await db.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_id UUID REFERENCES families(id) ON DELETE CASCADE,
        name VARCHAR(50) NOT NULL,
        type transaction_type NOT NULL,
        icon VARCHAR(50),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // FINANCIAL ACCOUNTS (Renamed from 'accounts' to avoid conflict)
    await db.query(`
      CREATE TABLE IF NOT EXISTS financial_accounts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_id UUID REFERENCES families(id) ON DELETE CASCADE,
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        name VARCHAR(100) NOT NULL,
        type account_type NOT NULL,
        current_balance NUMERIC(15, 2) DEFAULT 0.00,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // TRANSACTIONS
    await db.query(`
      CREATE TABLE IF NOT EXISTS transactions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        family_id UUID REFERENCES families(id) ON DELETE CASCADE,
        account_id UUID REFERENCES financial_accounts(id) ON DELETE CASCADE,
        category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
        amount NUMERIC(15, 2) NOT NULL,
        type transaction_type NOT NULL,
        transaction_date TIMESTAMPTZ DEFAULT NOW(),
        description TEXT,
        created_by UUID REFERENCES users(id),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    
    console.log('Tables created.');

    // 4. Indexes
    const queries = [
      'CREATE INDEX IF NOT EXISTS idx_users_family ON users(family_id)',
      'CREATE INDEX IF NOT EXISTS idx_accounts_family ON accounts(family_id)',
      'CREATE INDEX IF NOT EXISTS idx_transactions_family ON transactions(family_id)',
      'CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date)',
      'CREATE INDEX IF NOT EXISTS idx_transactions_account ON transactions(account_id)'
    ];

    for (const q of queries) {
      await db.query(q);
    }
    console.log('Indexes created.');

    console.log('Migration completed successfully.');
  } catch (error) {
    console.error('Migration failed:', error);
  } finally {
    await db.end();
  }
}

main();

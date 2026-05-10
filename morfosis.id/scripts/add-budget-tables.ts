
import { Pool } from "@neondatabase/serverless"
import fs from "fs"
import path from "path"

// Load .env.local manually
try {
    const envPath = path.resolve(process.cwd(), ".env.local")
    if (fs.existsSync(envPath)) {
        const envConfig = fs.readFileSync(envPath, "utf-8")
        envConfig.split("\n").forEach(line => {
            const [key, value] = line.split("=")
            if (key && value) {
                process.env[key.trim()] = value.trim().replace(/^["']|["']$/g, "")
            }
        })
    }
} catch (e) {
    console.warn("Failed to load .env.local", e)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function migrate() {
    const client = await pool.connect()
    try {
        console.log("Starting Budgeting System Migration...")

        // 1. Create BUDGETS table
        console.log("Creating 'budgets' table...")
        await client.query(`
            CREATE TABLE IF NOT EXISTS budgets (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                family_id UUID REFERENCES families(id) ON DELETE CASCADE,
                name VARCHAR(100) NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                total_limit NUMERIC(15, 2) DEFAULT 0,
                notes TEXT,
                is_active BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMPTZ DEFAULT NOW()
            );
        `)
        // No unique constraint on active time range yet, allowing overlapping budgets for now (e.g. Monthly vs Event)

        // 2. Create BUDGET_ITEMS table
        console.log("Creating 'budget_items' table...")
        await client.query(`
            CREATE TABLE IF NOT EXISTS budget_items (
                id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
                budget_id UUID REFERENCES budgets(id) ON DELETE CASCADE,
                category_id UUID REFERENCES categories(id) ON DELETE RESTRICT,
                planned_amount NUMERIC(15, 2) NOT NULL DEFAULT 0,
                notes TEXT,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                
                UNIQUE(budget_id, category_id) 
            );
        `)

        // 3. Update TRANSACTIONS table
        console.log("Updating 'transactions' table...")
        const check = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'transactions' AND column_name = 'budget_id'
        `)

        if (check.rowCount === 0) {
            await client.query(`
                ALTER TABLE transactions 
                ADD COLUMN budget_id UUID REFERENCES budgets(id) ON DELETE SET NULL;
            `)
            console.log("Added 'budget_id' column to transactions.")
            
            await client.query(`
                CREATE INDEX IF NOT EXISTS idx_transactions_budget ON transactions(budget_id);
            `)
            console.log("Created index on transactions(budget_id).")
        } else {
            console.log("'budget_id' column already exists on transactions.")
        }

        console.log("Migration completed successfully!")

    } catch (e) {
        console.error("Migration failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

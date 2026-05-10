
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
        console.log("Adding target_account_id column to transactions table...")
        
        // Check if column exists
        const check = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'transactions' AND column_name = 'target_account_id'
        `)

        if (check.rowCount === 0) {
            await client.query(`
                ALTER TABLE transactions 
                ADD COLUMN target_account_id UUID REFERENCES accounts(id) ON DELETE CASCADE;
            `)
            console.log("Successfully added 'target_account_id' column.")
            
            console.log("Creating index...")
            await client.query(`
                CREATE INDEX IF NOT EXISTS idx_transactions_target_account ON transactions(target_account_id);
            `)
            console.log("Successfully created index.")
        } else {
            console.log("'target_account_id' column already exists.")
        }
        
    } catch (e) {
        console.error("Migration failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

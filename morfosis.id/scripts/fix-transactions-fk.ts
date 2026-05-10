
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
        console.log("Starting Foreign Key Fix...")

        // 1. Drop existing constraints pointing to accounts_backup
        await client.query(`
            ALTER TABLE transactions 
            DROP CONSTRAINT IF EXISTS transactions_account_id_fkey;
        `)
        console.log("Dropped transactions_account_id_fkey")

        await client.query(`
            ALTER TABLE transactions
            DROP CONSTRAINT IF EXISTS transactions_target_account_id_fkey;
        `)
        console.log("Dropped transactions_target_account_id_fkey")

        // 2. Add new constraints pointing to financial_accounts
        console.log("Adding new constraint transactions_account_id_fkey -> financial_accounts(id)...")
        await client.query(`
            ALTER TABLE transactions
            ADD CONSTRAINT transactions_account_id_fkey
            FOREIGN KEY (account_id)
            REFERENCES financial_accounts(id)
            ON DELETE CASCADE;
        `)
        console.log("Added transactions_account_id_fkey")

        console.log("Adding new constraint transactions_target_account_id_fkey -> financial_accounts(id)...")
        await client.query(`
            ALTER TABLE transactions
            ADD CONSTRAINT transactions_target_account_id_fkey
            FOREIGN KEY (target_account_id)
            REFERENCES financial_accounts(id)
            ON DELETE SET NULL;
        `)
        console.log("Added transactions_target_account_id_fkey")

        console.log("Foreign Key Fix Completed Successfully!")

    } catch (e) {
        console.error("Migration failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

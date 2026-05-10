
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
        console.log("Starting Schema Update for Requests...")

        // 1. Add sort_order to financial_accounts
        console.log("Adding sort_order to financial_accounts...")
        await client.query(`
            ALTER TABLE financial_accounts 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)

        // 2. Add sort_order to budget_items
        console.log("Adding sort_order to budget_items...")
        await client.query(`
            ALTER TABLE budget_items 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)

        // 3. Add sort_order to categories
        console.log("Adding sort_order to categories...")
        await client.query(`
            ALTER TABLE categories 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)

        // 4. Update categories.type to VARCHAR to support 'both'
        console.log("Updating categories.type to VARCHAR...")
        // We need to alter the type. existing data 'income', 'expense' will cast fine to text.
        await client.query(`
            ALTER TABLE categories 
            ALTER COLUMN type TYPE VARCHAR(50);
        `)

        console.log("Schema Update completed successfully!")

    } catch (e) {
        console.error("Schema Update failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

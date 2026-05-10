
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
        console.log("Starting Schema Update for Requests (Round 2)...")

        // 1. Add sort_order to accounts (The actual table used)
        console.log("Adding sort_order to accounts...")
        await client.query(`
            ALTER TABLE accounts 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)
        
        // 2. Ensure categories type allows 'both' (Checking again or ensuring it's correct)
        // Previous run updated 'categories' table. I assume that is the correct table.
        // Let's verify 'categories' table has 'sort_order' just in case.
         await client.query(`
            ALTER TABLE categories 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)
        
         // 3. Ensure budget_items type allows 'both' (Checking again or ensuring it's correct)
         await client.query(`
            ALTER TABLE budget_items 
            ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0;
        `)


        console.log("Schema Update Round 2 completed successfully!")

    } catch (e) {
        console.error("Schema Update failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

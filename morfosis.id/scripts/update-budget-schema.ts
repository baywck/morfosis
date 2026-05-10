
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
        console.log("Starting Budget Schema Update...")

        // 1. Add sort_order to budget_items
        const checkSort = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'budget_items' AND column_name = 'sort_order'
        `)

        if (checkSort.rowCount === 0) {
            console.log("Adding 'sort_order' to budget_items...")
            await client.query(`
                ALTER TABLE budget_items 
                ADD COLUMN sort_order INTEGER DEFAULT 0;
            `)
        } else {
            console.log("'sort_order' already exists on budget_items.")
        }

        // 2. Add is_default to budgets
        const checkDefault = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'budgets' AND column_name = 'is_default'
        `)

        if (checkDefault.rowCount === 0) {
            console.log("Adding 'is_default' to budgets...")
            await client.query(`
                ALTER TABLE budgets 
                ADD COLUMN is_default BOOLEAN DEFAULT FALSE;
            `)
        } else {
            console.log("'is_default' already exists on budgets.")
        }
        
        console.log("Budget Schema Update Completed!")

    } catch (e) {
        console.error("Migration failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

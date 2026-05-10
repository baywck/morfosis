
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
        console.log("Adding logo column to accounts table...")
        
        // Check if column exists
        const check = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'accounts' AND column_name = 'logo'
        `)

        if (check.rowCount === 0) {
            await client.query(`
                ALTER TABLE accounts
                ADD COLUMN logo VARCHAR(255)
            `)
            console.log("Successfully added 'logo' column.")
        } else {
            console.log("'logo' column already exists.")
        }
        
    } catch (e) {
        console.error("Migration failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

migrate()

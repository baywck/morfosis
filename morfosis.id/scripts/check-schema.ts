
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

// Expects process.env.DATABASE_URL to be set
console.log("Using Database:", process.env.DATABASE_URL ? "Set" : "Not Set")
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function checkSchema() {
    const client = await pool.connect()
    try {
        console.log("Checking accounts table columns:")
        const accountsCols = await client.query(`
            SELECT column_name, data_type, udt_name
            FROM information_schema.columns 
            WHERE table_name = 'accounts'
        `)
        console.table(accountsCols.rows)

        console.log("\nChecking enum types:")
        const enums = await client.query(`
            SELECT t.typname, e.enumlabel
            FROM pg_type t
            JOIN pg_enum e ON t.oid = e.enumtypid
            JOIN pg_catalog.pg_namespace n ON n.oid = t.typnamespace
            WHERE n.nspname = 'public'
        `)
        console.table(enums.rows)

    } finally {
        client.release()
        await pool.end()
    }
}

checkSchema()

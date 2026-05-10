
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

async function runMigration() {
    const client = await pool.connect()
    try {
        console.log("Starting Index Creation...");

        // Index for sorting and filtering by family
        console.log("Creating idx_transactions_family_date...");
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_transactions_family_date 
            ON transactions (family_id, transaction_date DESC);
        `);

        // Index for summary calculation (Covering Index)
        console.log("Creating idx_transactions_family_type_amount...");
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_transactions_family_type_amount 
            ON transactions (family_id, type, amount);
        `);

        console.log("Indexes created successfully.");

    } catch (e) {
        console.error("Migration Failed:", e);
    } finally {
        client.release()
        await pool.end()
    }
}

runMigration()

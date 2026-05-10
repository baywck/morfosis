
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

async function fixFamilyIds() {
    const client = await pool.connect()
    try {
        console.log("Fixing NULL family_id...");

        const res = await client.query(`
            UPDATE transactions t
            SET family_id = a.family_id
            FROM financial_accounts a
            WHERE t.account_id = a.id
            AND t.family_id IS NULL
            RETURNING t.id, t.family_id
        `);

        console.log(`Updated ${res.rowCount} transactions.`);
        res.rows.forEach(r => console.log(`Fixed transaction ${r.id} -> family ${r.family_id}`));

    } catch (e) {
        console.error("Fix Failed:", e);
    } finally {
        client.release()
        await pool.end()
    }
}

fixFamilyIds()

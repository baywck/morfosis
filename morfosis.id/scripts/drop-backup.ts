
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

async function dropBackup() {
    const client = await pool.connect()
    try {
        console.log("Dropping accounts_backup table...")
        await client.query("DROP TABLE IF EXISTS accounts_backup")
        console.log("accounts_backup dropped.")

    } catch (e) {
        console.error("Failed to drop table:", e);
    } finally {
        client.release()
        await pool.end()
    }
}

dropBackup()

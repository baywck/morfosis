
import { Pool } from "@neondatabase/serverless"
import * as fs from 'fs'
import * as path from 'path'

// Load .env.local manually
try {
    const envPath = path.resolve(process.cwd(), '.env.local')
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf-8')
        envContent.split('\n').forEach(line => {
            const match = line.match(/^([^=]+)=(.*)$/)
            if (match) {
                const key = match[1].trim()
                const value = match[2].trim().replace(/^['"](.*)['"]$/, '$1')
                if (!process.env[key]) {
                    process.env[key] = value
                }
            }
        })
    }
} catch (e) {
    console.warn("Failed to load .env.local", e)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function main() {
    const client = await pool.connect()
    try {
        console.log("Adding deleted_at to categories...")
        await client.query("ALTER TABLE categories ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL")
        console.log("Done.")
    } catch (e) {
        console.error(e)
    } finally {
        client.release()
        await pool.end()
    }
}

main()

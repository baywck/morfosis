
import { Pool } from "@neondatabase/serverless"
import fs from "fs"
import path from "path"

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
} catch (e) {}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function inspect() {
    const client = await pool.connect()
    try {
        console.log("Inspecting 'budgets' table...")
        const budgetsCols = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'budgets'
        `)
        console.log(budgetsCols.rows)

        console.log("Inspecting 'budget_items' table...")
        const budgetItemsCols = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'budget_items'
        `)
        console.log(budgetItemsCols.rows)

    } catch (e) {
        console.error(e)
    } finally {
        client.release()
        await pool.end()
    }
}

inspect()

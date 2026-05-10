
import { Pool } from "@neondatabase/serverless"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function main() {
    const client = await pool.connect()
    try {
        console.log("Checking if is_default column exists in budgets table...")

        // Check if column exists
        const res = await client.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name='budgets' AND column_name='is_default'
        `)

        if (res.rowCount === 0) {
            console.log("Adding is_default column...")
            await client.query(`
                ALTER TABLE budgets 
                ADD COLUMN is_default BOOLEAN DEFAULT FALSE
            `)
            console.log("Column added successfully.")
        } else {
            console.log("Column already exists.")
        }

    } catch (error) {
        console.error("Error updating schema:", error)
    } finally {
        client.release()
        await pool.end()
    }
}

main()


import { Pool } from "@neondatabase/serverless"

// Expects process.env.DATABASE_URL to be set by the shell
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function listUsers() {
    const client = await pool.connect()
    try {
        const res = await client.query("SELECT id, name, email FROM users")
        console.table(res.rows)
    } finally {
        client.release()
        await pool.end()
    }
}
listUsers()

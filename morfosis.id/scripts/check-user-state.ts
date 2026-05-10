import { Pool } from "@neondatabase/serverless"

// Expects process.env.DATABASE_URL to be set by the shell
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function checkUser(email: string) {
    const client = await pool.connect()
    try {
        console.log(`Checking user: ${email}`)
        
        // Get User
        const userRes = await client.query("SELECT id, name, email, default_family_id FROM users WHERE email = $1", [email])
        const user = userRes.rows[0]
        
        if (!user) {
            console.log("User not found")
            return
        }
        console.log("User:", user)

        // Get Memberships
        const membersRes = await client.query(`
            SELECT fm.family_id, f.name as family_name, fm.role 
            FROM family_members fm
            JOIN families f ON fm.family_id = f.id
            WHERE fm.user_id = $1
        `, [user.id])
        
        console.log("Memberships:", membersRes.rows)
        
        // Orphan Check Logic Simulation
        console.log("\n--- Logic Simulation ---")
        if (user.default_family_id) {
             const isMember = membersRes.rows.some(m => m.family_id === user.default_family_id)
             console.log(`Has default family ${user.default_family_id}: Member? ${isMember}`)
             if (!isMember) console.log("-> Inconsistency: Default family set but not a member.")
        } else {
            console.log("No default family set.")
        }
        
        if (membersRes.rows.length === 0) {
            console.log("-> TRUE ORPHAN: No memberships found.")
        } else {
            console.log("-> Not an orphan: Has memberships.")
        }

    } finally {
        client.release()
        await pool.end()
    }
}

// Get email from args
const email = process.argv[2]
if (!email) {
    console.log("Please provide email as argument")
    process.exit(1)
}

checkUser(email)

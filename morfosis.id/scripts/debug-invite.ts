import { Pool } from "@neondatabase/serverless"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function checkToken() {
    const token = "01324c33b290ea9547a47464f7c3ab4de184342a24737b3ee7a853f69e41fffb"
    const client = await pool.connect()
    try {
        console.log("Checking token:", token)
        const timeRes = await client.query("SELECT NOW()")
        console.log("DB NOW():", timeRes.rows[0].now)

        const res = await client.query("SELECT * FROM invitations WHERE token = $1", [token])
        console.log("Result count:", res.rows.length)
        if (res.rows.length > 0) {
            console.log("Row:", res.rows[0])
            console.log("Now:", new Date().toISOString())
            console.log("Expires:", res.rows[0].expires_at.toISOString())
            console.log("Status:", res.rows[0].status)
            
            if (new Date() > res.rows[0].expires_at) {
                console.log("EXPIRED")
            }
            
            const familyId = res.rows[0].family_id
            const famRes = await client.query("SELECT * FROM families WHERE id = $1", [familyId])
            console.log("Family Found:", famRes.rows.length > 0)
            if (famRes.rows.length > 0) console.log("Family:", famRes.rows[0])

        } else {
            console.log("Token NOT FOUND")
        }
        
        console.log("--- Recent Invites ---")
        const recent = await client.query("SELECT * FROM invitations ORDER BY created_at DESC LIMIT 5")
        console.log(recent.rows)
    } catch (e) {
        console.error(e)
    } finally {
        client.release()
    }
}

checkToken()

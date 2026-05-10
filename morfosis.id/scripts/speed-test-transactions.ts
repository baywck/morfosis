
import { Pool } from "@neondatabase/serverless"
import fs from "fs"
import path from "path"
import { performance } from "perf_hooks"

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

if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is not defined in .env.local")
    process.exit(1)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function speedTest() {
    const client = await pool.connect()
    try {
        console.log("--- Starting Transaction API Speed Test ---")

        // 1. Find a family with transactions
        const familyRes = await client.query(`
            SELECT family_id, COUNT(*) as count 
            FROM transactions 
            GROUP BY family_id 
            ORDER BY count DESC 
            LIMIT 1
        `)

        if (familyRes.rows.length === 0) {
            console.log("No transactions found in database to test with.")
            return
        }

        const familyId = familyRes.rows[0].family_id
        console.log(`Testing with Family ID: ${familyId} (${familyRes.rows[0].count} transactions)`)

        // 2. Test Data Query (limit 5 - dashboard style)
        const limit = 5
        const dataQuery = `
            SELECT 
                t.id,
                t.amount,
                t.transaction_date as date,
                t.description,
                t.type,
                t.category_id,
                t.account_id,
                t.target_account_id,
                t.budget_id as plan_id,
                t.created_at,
                c.name as category_name,
                c.icon as category_icon,
                json_build_object('id', c.id, 'name', c.name, 'icon', c.icon) as category,
                json_build_object('id', a.id, 'name', a.name) as account,
                json_build_object('id', ta.id, 'name', ta.name) as to_account
            FROM transactions t
            LEFT JOIN categories c ON t.category_id = c.id
            LEFT JOIN financial_accounts a ON t.account_id = a.id
            LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
            WHERE t.family_id = $1
            ORDER BY t.transaction_date DESC, t.created_at DESC
            LIMIT $2
        `

        console.log("\nRunning Data Query (limit 5)...")
        const startData = performance.now()
        const dataExplain = await client.query(`EXPLAIN ANALYZE ${dataQuery}`, [familyId, limit])
        await client.query(dataQuery, [familyId, limit])
        const endData = performance.now()
        console.log(`Data Query took: ${(endData - startData).toFixed(2)}ms`)
        console.log("EXPLAIN ANALYZE Data Query:")
        console.log(dataExplain.rows.map(r => r['QUERY PLAN']).join('\n'))

        // 3. Test Summary Query
        const summaryQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as expense
            FROM transactions t
            WHERE t.family_id = $1
        `

        console.log("\nRunning Summary Query...")
        const startSum = performance.now()
        const sumExplain = await client.query(`EXPLAIN ANALYZE ${summaryQuery}`, [familyId])
        await client.query(summaryQuery, [familyId])
        const endSum = performance.now()
        console.log(`Summary Query took: ${(endSum - startSum).toFixed(2)}ms`)
        console.log("EXPLAIN ANALYZE Summary Query:")
        console.log(sumExplain.rows.map(r => r['QUERY PLAN']).join('\n'))

        // 4. Test Combined Time (Simulation of route.ts)
        console.log("\nSimulating full API call (both queries)...")
        const startFull = performance.now()
        await Promise.all([
            client.query(dataQuery, [familyId, limit]),
            client.query(summaryQuery, [familyId])
        ])
        const endFull = performance.now()
        console.log(`Full simulated API call took: ${(endFull - startFull).toFixed(2)}ms`)

        console.log("\n--- Speed Test Complete ---")

    } catch (e) {
        console.error("Speed Test Failed:", e)
    } finally {
        client.release()
        await pool.end()
    }
}

speedTest()

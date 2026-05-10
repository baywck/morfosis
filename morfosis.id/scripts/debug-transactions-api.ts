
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
} catch (e) {
    console.warn("Failed to load .env.local", e)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function debugApi() {
    const client = await pool.connect()
    try {
        console.log("Simulating Transaction API...");

        // Mock User & Params
        // Family ID from previous context: 'd68e84e2-c1e8-4e99-a0bb-8911a93432dc'
        const familyId = 'd68e84e2-c1e8-4e99-a0bb-8911a93432dc';
        const limit = 50;

        // Query Logic (Copied from route.ts)
        let whereConditions = [`t.family_id = $1`];
        const values: any[] = [familyId];
        let paramCount = 1;
        let requiresJoinForFilter = false;

        const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

        const joinClause = `
            LEFT JOIN categories c ON t.category_id = c.id
            LEFT JOIN financial_accounts a ON t.account_id = a.id
            LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
        `;

        const dataQuery = `
            SELECT 
                t.id, t.amount
            FROM transactions t
            ${joinClause}
            ${whereClause}
            ORDER BY t.transaction_date DESC, t.created_at DESC
            LIMIT $${paramCount + 1}
        `;

        const summaryQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as expense
            FROM transactions t
            ${requiresJoinForFilter ? joinClause : ''}
            ${whereClause}
        `;

        console.log("Data Query:", dataQuery);
        console.log("Values:", [...values, limit]);

        console.log("Running Data Query...");
        const dataRes = await client.query(dataQuery, [...values, limit]);
        console.log(`Data Query Success. Rows: ${dataRes.rowCount}`);

        console.log("Running Summary Query (optimized, no joins)...");
        console.log("Summary Query:", summaryQuery);
        const summaryRes = await client.query(summaryQuery, values);
        console.log("Summary Query Success:", summaryRes.rows[0]);

    } catch (e) {
        console.error("API Simulation Failed:", e);
    } finally {
        client.release()
        await pool.end()
    }
}

debugApi()

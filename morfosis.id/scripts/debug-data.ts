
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

async function inspect() {
    const client = await pool.connect()
    try {
        const backupCount = await client.query('SELECT count(*) FROM accounts_backup');
        const financialCount = await client.query('SELECT count(*) FROM financial_accounts');
        const accountsCount = await client.query('SELECT count(*) FROM accounts');

        console.log(`accounts_backup count: ${backupCount.rows[0].count}`);
        console.log(`financial_accounts count: ${financialCount.rows[0].count}`);
        console.log(`accounts (NextAuth) count: ${accountsCount.rows[0].count}`);

        // Check if IDs in financial_accounts match accounts_backup
        const overlap = await client.query(`
            SELECT count(*) 
            FROM financial_accounts fa
            JOIN accounts_backup ab ON fa.id = ab.id
        `);
        console.log(`Overlap count (financial_accounts IDs present in accounts_backup): ${overlap.rows[0].count}`);

        // Check columns of accounts_backup vs financial_accounts
        console.log("\n--- accounts_backup Columns ---");
        const colsBackup = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'accounts_backup'");
        console.log(colsBackup.rows.map(r => r.column_name).join(", "));

        console.log("\n--- financial_accounts Columns ---");
        const colsFinancial = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'financial_accounts'");
        console.log(colsFinancial.rows.map(r => r.column_name).join(", "));

    } catch (e) {
        console.error(e);
    } finally {
        client.release()
        await pool.end()
    }
}

inspect()

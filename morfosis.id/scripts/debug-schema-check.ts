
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
        console.log("--- FOREIGN KEYS TO ACCOUNTS_BACKUP ---");
        const constraintsRes = await client.query(`
            SELECT
                tc.constraint_name, 
                tc.table_name, 
                kcu.column_name, 
                ccu.table_name AS foreign_table_name,
                ccu.column_name AS foreign_column_name 
            FROM 
                information_schema.table_constraints AS tc 
                JOIN information_schema.key_column_usage AS kcu
                  ON tc.constraint_name = kcu.constraint_name
                  AND tc.table_schema = kcu.table_schema
                JOIN information_schema.constraint_column_usage AS ccu
                  ON ccu.constraint_name = tc.constraint_name
                  AND ccu.table_schema = tc.table_schema
            WHERE ccu.table_name = 'accounts_backup' AND tc.constraint_type = 'FOREIGN KEY';
        `);
        if (constraintsRes.rowCount === 0) {
            console.log("No foreign keys found referencing accounts_backup.");
        } else {
            constraintsRes.rows.forEach(r =>
                console.log(`${r.constraint_name}: ${r.table_name}.${r.column_name} -> ${r.foreign_table_name}.${r.foreign_column_name}`)
            );
        }

        console.log("\n--- CONSTRAINTS ON TRANSACTIONS (New State) ---");
        const transRes = await client.query(`
             SELECT
                tc.constraint_name, 
                tc.table_name, 
                kcu.column_name, 
                ccu.table_name AS foreign_table_name,
                ccu.column_name AS foreign_column_name 
            FROM 
                information_schema.table_constraints AS tc 
                JOIN information_schema.key_column_usage AS kcu
                  ON tc.constraint_name = kcu.constraint_name
                  AND tc.table_schema = kcu.table_schema
                JOIN information_schema.constraint_column_usage AS ccu
                  ON ccu.constraint_name = tc.constraint_name
                  AND ccu.table_schema = tc.table_schema
            WHERE tc.table_name = 'transactions' AND tc.constraint_type = 'FOREIGN KEY';
        `);
        transRes.rows.forEach(r =>
            console.log(`${r.constraint_name}: ${r.column_name} -> ${r.foreign_table_name}.${r.foreign_column_name}`)
        );


    } catch (e) {
        console.error(e);
    } finally {
        client.release()
        await pool.end()
    }
}

inspect()

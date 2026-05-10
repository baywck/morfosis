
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
        console.log("--- TABLES ---");
        const tablesParams = await client.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
        `);
        tablesParams.rows.forEach(r => console.log(r.table_name));

        console.log("\n--- CONSTRAINTS ON FAMILY_MEMBERS ---");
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
            WHERE tc.table_name = 'family_members' AND tc.constraint_type = 'FOREIGN KEY';
        `);
        constraintsRes.rows.forEach(r =>
            console.log(`${r.constraint_name}: ${r.column_name} -> ${r.foreign_table_name}.${r.foreign_column_name}`)
        );

        console.log("\n--- COLUMNS ON FAMILY_MEMBERS ---");
        const columnsRes = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'family_members'
        `);
        columnsRes.rows.forEach(r => console.log(`${r.column_name}: ${r.data_type}`));

        console.log("\n--- DEBUG BUDGET ITEMS ---");
        const familyId = 'd68e84e2-c1e8-4e99-a0bb-8911a93432dc';

        // Get budgets
        const budgetRes = await client.query(`SELECT id, name FROM budgets WHERE family_id = $1`, [familyId]);
        console.log(`Found ${budgetRes.rowCount} budgets`);

        for (const budget of budgetRes.rows) {
            console.log(`\nBudget: ${budget.name} (${budget.id})`);
            const itemsRes = await client.query(`
                SELECT bi.id, bi.category_id, bi.planned_amount, c.name, c.family_id as cat_family_id
                FROM budget_items bi
                JOIN categories c ON bi.category_id = c.id
                WHERE bi.budget_id = $1
                ORDER BY c.name
            `, [budget.id]);
            itemsRes.rows.forEach(r => console.log(r));
        }

        console.log("\n--- DEBUG FAMILY MEMBERSHIPS ---");
        const userId = 'f8c4f654-74d2-44ff-a736-1a80fbf9e404';

        const membersRes = await client.query(`
            SELECT fm.family_id, f.name as family_name, fm.role 
            FROM family_members fm
            JOIN families f ON fm.family_id = f.id
            WHERE fm.user_id = $1
        `, [userId]);
        membersRes.rows.forEach(r => console.log(r));

        console.log("\n--- COLUMNS ON USERS ---");
        const userColsRes = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'users'
        `);
        userColsRes.rows.forEach(r => console.log(`${r.column_name}: ${r.data_type}`));

        console.log("\n--- COLUMNS ON ACCOUNTS ---");
        const accountColsRes = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'accounts'
        `);
        accountColsRes.rows.forEach(r => console.log(`${r.column_name}: ${r.data_type}`));

        console.log("\n--- ORPHANED FAMILY MEMBERS (Violating FK logic but existing) ---");
        const orphanMembersRes = await client.query(`
            SELECT fm.user_id, fm.family_id 
            FROM family_members fm
            LEFT JOIN users u ON fm.user_id = u.id
            WHERE u.id IS NULL
        `);
        console.log(`Found ${orphanMembersRes.rowCount} orphaned family members`);
        orphanMembersRes.rows.forEach(r => console.log(r));

        console.log("\n--- USERS WITH FIREBASE ACCOUNT BUT POTENTIALLY MISMATCHED ID ---");
        console.log("\n--- TRIGGERS ---");
        const triggersRes = await client.query(`
            SELECT trigger_name, event_manipulation, event_object_table, action_statement 
            FROM information_schema.triggers
        `);
        triggersRes.rows.forEach(r => console.log(r));

        console.log("\n--- CHECK SPECIFIC USER ID ---");
        const targetId = '14c1d416-cac6-4c6e-b9c9-729b94b9e45c';
        const targetRes = await client.query('SELECT id, email, name FROM users WHERE id = $1', [targetId]);
        console.log('Target User Found:', targetRes.rows);

        console.log("\n--- ALL USERS ---");
        const allUsersRes = await client.query('SELECT id, email, name FROM users');
        allUsersRes.rows.forEach(r => console.log(r));

    } catch (e) {
        console.error(e);
    } finally {
        client.release()
        await pool.end()
    }
}

inspect()

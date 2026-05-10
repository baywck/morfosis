import { NextRequest, NextResponse } from "next/server";
export const dynamic = 'force-dynamic';
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        // Fetch families and their members
        const familiesResult = await db.query(`
            SELECT f.id, f.name, f.subscription_plan, fm.role,
                   CASE WHEN f.id = $2 THEN true ELSE false END as is_default
            FROM families f
            JOIN family_members fm ON f.id = fm.family_id
            WHERE fm.user_id = $1
            ORDER BY f.created_at ASC
        `, [user.id, user.default_family_id]);

        const families = familiesResult.rows;

        // For each family, fetch members
        // This could be optimized into a single query with json_agg but this is safer for compatibility
        for (const family of families) {
            const membersRes = await db.query(`
                SELECT u.id, u.name, u.email, u.image as avatar_url, fm.role, 'active' as status
                FROM users u
                JOIN family_members fm ON u.id = fm.user_id
                WHERE fm.family_id = $1
            `, [family.id]);
            family.members = membersRes.rows;
            // Ensure proper owner mapping (admin role roughly equates to owner/admin for display)
            family.owner_id = membersRes.rows.find((m: any) => m.role === 'admin')?.id || membersRes.rows[0]?.id;
        }

        return NextResponse.json(families);
    } catch (error) {
        console.error("Fetch families error:", error);
        return NextResponse.json({ error: "Failed to fetch families" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    try {
        const body = await req.json();
        const { name } = body;
        
        if (!name) return NextResponse.json({ error: "Name is required" }, { status: 400 });

        const client = await db.connect();
        try {
            await client.query("BEGIN");
            
            // Create Family
            const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [name]);
            const familyId = famRes.rows[0].id;
            
            // Add Member (Admin)
            await client.query("INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')", [familyId, user.id]);
            
            // Create Default Cash Account
            await client.query(`
                INSERT INTO financial_accounts (name, type, current_balance, family_id, user_id, created_at, updated_at, sort_order)
                VALUES ('Cash', 'cash', 0, $1, $2, NOW(), NOW(), 0)
            `, [familyId, user.id]);
            
            await client.query("COMMIT");
            return NextResponse.json({ success: true, familyId });
        } catch (e) {
            await client.query("ROLLBACK");
            console.error("Create family transaction error:", e);
            throw e;
        } finally {
            client.release();
        }
    } catch (error) {
        return NextResponse.json({ error: "Failed to create family" }, { status: 500 });
    }
}

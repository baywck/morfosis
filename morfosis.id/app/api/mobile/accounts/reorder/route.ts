import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // Check if user is admin
        const roleResult = await db.query(
            "SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2",
            [user.id, user.default_family_id]
        );
        
        if (roleResult.rows[0]?.role !== 'admin') {
            return NextResponse.json({ error: "Only admins can reorder accounts" }, { status: 403 });
        }

        const body = await req.json();
        const { items } = body as { items: { id: string; sort_order: number }[] };

        if (!items || !Array.isArray(items)) {
            return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
        }

        const client = await db.connect();
        try {
            await client.query('BEGIN');
            
            for (const item of items) {
                await client.query(
                    'UPDATE financial_accounts SET sort_order = $1 WHERE id = $2 AND family_id = $3', 
                    [item.sort_order, item.id, user.default_family_id]
                );
            }
            
            await client.query('COMMIT');
            return NextResponse.json({ success: true });
        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error("Reorder accounts error:", error);
        return NextResponse.json({ error: "Failed to reorder accounts" }, { status: 500 });
    }
}

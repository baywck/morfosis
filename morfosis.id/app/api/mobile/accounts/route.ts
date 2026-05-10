import { NextRequest, NextResponse } from "next/server";
export const dynamic = 'force-dynamic';
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { z } from "zod";

const AccountSchema = z.object({
    name: z.string().min(1, "Name is required"),
    type: z.enum(['investment', 'e-wallet', 'cash', 'bank']),
    current_balance: z.coerce.number().default(0),
    logo: z.string().optional().nullable(),
});

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        // Get user's role in the family
        const roleResult = await db.query(
            "SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2",
            [user.id, user.default_family_id]
        );
        const userRole = roleResult.rows[0]?.role || 'member';

        const result = await db.query(
            "SELECT * FROM financial_accounts WHERE family_id = $1 ORDER BY sort_order ASC, created_at DESC", 
            [user.default_family_id]
        );
        
        return NextResponse.json({
            accounts: result.rows,
            userRole: userRole,
            isAdmin: userRole === 'admin'
        });
    } catch (error) {
        console.error("Fetch accounts error:", error);
        return NextResponse.json({ error: "Failed to fetch accounts" }, { status: 500 });
    }
}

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
            return NextResponse.json({ error: "Only admins can create accounts" }, { status: 403 });
        }

        const body = await req.json();
        const validated = AccountSchema.safeParse(body);
        
        if (!validated.success) {
            return NextResponse.json({ error: validated.error.issues[0].message }, { status: 400 });
        }

        const { name, type, current_balance, logo } = validated.data;

        const result = await db.query(`
            INSERT INTO financial_accounts (name, type, current_balance, logo, family_id, user_id, created_at, updated_at, sort_order)
            VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW(), (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM financial_accounts WHERE family_id = $5))
            RETURNING *
        `, [name, type, current_balance, logo, user.default_family_id, user.id]);

        return NextResponse.json({ success: true, account: result.rows[0] });
    } catch (error) {
        console.error("Create account error:", error);
        return NextResponse.json({ error: "Failed to create account" }, { status: 500 });
    }
}

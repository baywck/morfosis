import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { z } from "zod";

const AccountSchema = z.object({
    name: z.string().min(1, "Name is required"),
    type: z.enum(['investment', 'e-wallet', 'cash', 'bank']),
    current_balance: z.coerce.number().default(0),
    logo: z.string().optional().nullable(),
});

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: accountId } = await params;

    try {
        // Verify account exists and belongs to user's family
        const accountRes = await db.query(
            "SELECT family_id FROM financial_accounts WHERE id = $1",
            [accountId]
        );
        
        if (accountRes.rowCount === 0) {
            return NextResponse.json({ error: "Account not found" }, { status: 404 });
        }
        
        const familyId = accountRes.rows[0].family_id;
        
        // Check if user is admin of this family
        const roleResult = await db.query(
            "SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2",
            [user.id, familyId]
        );
        
        if (roleResult.rows[0]?.role !== 'admin') {
            return NextResponse.json({ error: "Only admins can edit accounts" }, { status: 403 });
        }

        const body = await req.json();
        const validated = AccountSchema.safeParse(body);
        
        if (!validated.success) {
            return NextResponse.json({ error: validated.error.issues[0].message }, { status: 400 });
        }

        const { name, type, current_balance, logo } = validated.data;

        const result = await db.query(`
            UPDATE financial_accounts 
            SET name = $1, type = $2, current_balance = $3, logo = $4, updated_at = NOW()
            WHERE id = $5
            RETURNING *
        `, [name, type, current_balance, logo, accountId]);

        return NextResponse.json({ success: true, account: result.rows[0] });
    } catch (error) {
        console.error("Update account error:", error);
        return NextResponse.json({ error: "Failed to update account" }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: accountId } = await params;

    try {
        // Verify account exists and belongs to user's family
        const accountRes = await db.query(
            "SELECT family_id FROM financial_accounts WHERE id = $1",
            [accountId]
        );
        
        if (accountRes.rowCount === 0) {
            return NextResponse.json({ error: "Account not found" }, { status: 404 });
        }
        
        const familyId = accountRes.rows[0].family_id;
        
        // Check if user is admin of this family
        const roleResult = await db.query(
            "SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2",
            [user.id, familyId]
        );
        
        if (roleResult.rows[0]?.role !== 'admin') {
            return NextResponse.json({ error: "Only admins can delete accounts" }, { status: 403 });
        }

        await db.query("DELETE FROM financial_accounts WHERE id = $1", [accountId]);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Delete account error:", error);
        return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
    }
}

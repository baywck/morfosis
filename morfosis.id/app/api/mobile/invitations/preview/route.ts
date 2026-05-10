import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Public endpoint - no auth required
// Returns minimal invite info for display on login/register screens
export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });

    try {
        const res = await db.query(
            `SELECT i.id, f.name as family_name, u.name as inviter_name
             FROM invitations i
             JOIN families f ON f.id = i.family_id
             JOIN users u ON u.id = i.inviter_id
             WHERE i.token = $1 AND i.status = 'pending'`,
            [token]
        );

        if (res.rows.length === 0) {
            return NextResponse.json({ error: "Invalid or expired invitation" }, { status: 404 });
        }

        const invite = res.rows[0];

        return NextResponse.json({
            family_name: invite.family_name,
            inviter_name: invite.inviter_name,
        });

    } catch (error) {
        console.error("Preview invitation error:", error);
        return NextResponse.json({ error: "Failed to fetch invitation" }, { status: 500 });
    }
}

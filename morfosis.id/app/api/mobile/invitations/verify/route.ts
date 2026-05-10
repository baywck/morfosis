import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) return NextResponse.json({ error: "Token required" }, { status: 400 });

    try {
        const res = await db.query(
            "SELECT id, family_id, email, status FROM invitations WHERE token = $1 AND status = 'pending'",
            [token]
        );

        if (res.rows.length === 0) {
            return NextResponse.json({ error: "Invalid token" }, { status: 404 });
        }

        const invite = res.rows[0];

        // Ensure the token matches the logged-in user's email
        // Security check: Invites track email, so only that email should accept?
        // Or if emails don't match (e.g. user registered with different Google email), should we allow?
        // Usually, yes, but we might want to warn.
        // For strict security, we check `invite.email === user.email`.
        // Let's enforce it for now.
        if (invite.email && invite.email !== user.email) {
             return NextResponse.json({ error: "This invitation was sent to a different email address." }, { status: 403 });
        }

        return NextResponse.json(invite);

    } catch (error) {
        console.error("Verify token error:", error);
        return NextResponse.json({ error: "Failed to set verification" }, { status: 500 });
    }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { v4 as uuidv4 } from "uuid";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const result = await db.query(`
            SELECT i.id, i.family_id, f.name as family_name, i.inviter_id, u.name as inviter_name, i.created_at
            FROM invitations i
            JOIN families f ON i.family_id = f.id
            LEFT JOIN users u ON i.inviter_id = u.id
            WHERE i.email = $1 AND i.status = 'pending'
            ORDER BY i.created_at DESC
        `, [user.email]);

        return NextResponse.json(result.rows);
    } catch (error) {
        console.error("Fetch invitations error:", error);
        return NextResponse.json({ error: "Failed to fetch invitations" }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const { email, familyId } = await req.json();

        if (!familyId) {
            return NextResponse.json({ error: "Family ID required" }, { status: 400 });
        }

        // 1. Check if user is already a member (Only if email provided)
        if (email) {
            const userRes = await db.query("SELECT id FROM users WHERE email = $1", [email]);
            if (userRes.rows.length > 0) {
                const userId = userRes.rows[0].id;
                const memberCheck = await db.query(
                    "SELECT 1 FROM family_members WHERE family_id = $1 AND user_id = $2",
                    [familyId, userId]
                );
                if (memberCheck.rows.length > 0) {
                    return NextResponse.json({ error: "User is already a member" }, { status: 400 });
                }
            }

            // 2. Check for existing pending invitation (Only if email provided)
            const inviteCheck = await db.query(
                "SELECT 1 FROM invitations WHERE family_id = $1 AND email = $2 AND status = 'pending'",
                [familyId, email]
            );
            if (inviteCheck.rows.length > 0) {
                return NextResponse.json({ error: "Invitation already sent" }, { status: 400 });
            }
        }

        // 3. Create Invitation
        const token = uuidv4();
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // 7 days expiry

        await db.query(`
            INSERT INTO invitations (email, token, family_id, inviter_id, status, expires_at)
            VALUES ($1, $2, $3, $4, 'pending', $5)
        `, [email || null, token, familyId, user.id, expiresAt]);

        return NextResponse.json({ success: true, token });

    } catch (error) {
        console.error("Create invitation error:", error);
        return NextResponse.json({ error: "Failed to create invitation" }, { status: 500 });
    }
}

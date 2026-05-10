import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const { invitationId, action } = await req.json();

        if (!invitationId || !['accept', 'decline'].includes(action)) {
            return NextResponse.json({ error: "Invalid request" }, { status: 400 });
        }

        const client = await db.connect();
        try {
            await client.query("BEGIN");

            // 1. Fetch Invitation
            const res = await client.query(
                "SELECT * FROM invitations WHERE id = $1 AND (email = $2 OR email IS NULL) AND status = 'pending' FOR UPDATE",
                [invitationId, user.email]
            );

            if (res.rows.length === 0) {
                await client.query("ROLLBACK");
                return NextResponse.json({ error: "Invitation not found or invalid" }, { status: 404 });
            }

            const invitation = res.rows[0];

            if (action === 'accept') {
                // Add to Family Members
                // Verify not already member
                const memberCheck = await client.query(
                    "SELECT 1 FROM family_members WHERE family_id = $1 AND user_id = $2",
                    [invitation.family_id, user.id]
                );
                
                if (memberCheck.rows.length === 0) {
                    await client.query(
                        "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'member')",
                        [invitation.family_id, user.id]
                    );
                }

                // Update Invitation Status & Claim it with email
                await client.query("UPDATE invitations SET status = 'accepted', email = $2 WHERE id = $1", [invitationId, user.email]);
                
                // Set this family as default if user doesn't have a default family OR switch to this one
                await client.query(
                    "UPDATE users SET default_family_id = $1 WHERE id = $2",
                    [invitation.family_id, user.id]
                );
            
            } else {
                // Decline
                await client.query("UPDATE invitations SET status = 'declined' WHERE id = $1", [invitationId]);
            }

            await client.query("COMMIT");
            return NextResponse.json({ success: true });

        } catch (e) {
            await client.query("ROLLBACK");
            throw e;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error("Respond invitation error:", error);
        return NextResponse.json({ error: "Failed to process invitation" }, { status: 500 });
    }
}

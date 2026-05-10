import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

// Delete Member
export async function DELETE(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const { targetUserId, familyId } = body;

        if (!targetUserId || !familyId) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });

        const client = await db.connect();
        try {
            await client.query("BEGIN");

            // 1. Check requester is Admin
            const reqRole = await client.query("SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2", [user.id, familyId]);
            if (reqRole.rows.length === 0 || reqRole.rows[0].role !== 'admin') {
                await client.query("ROLLBACK");
                return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
            }

            // 2. Prevent deleting yourself via this route (use leave?)
            if (targetUserId === user.id) {
                 await client.query("ROLLBACK");
                 return NextResponse.json({ error: "Cannot remove yourself" }, { status: 400 });
            }

            // 3. Remove Member
            await client.query("DELETE FROM family_members WHERE user_id = $1 AND family_id = $2", [targetUserId, familyId]);
            
            // 4. Update user default family if needed
            // User might need a new default family or become orphan, but NextJS actions handle rescue. 
            // We just set to NULL for now.
            await client.query("UPDATE users SET default_family_id = NULL WHERE id = $1 AND default_family_id = $2", [targetUserId, familyId]);

            await client.query("COMMIT");
            return NextResponse.json({ success: true });
        } catch (e) {
            await client.query("ROLLBACK");
            throw e;
        } finally {
            client.release();
        }
    } catch (e) {
        return NextResponse.json({ error: "Failed to remove member" }, { status: 500 });
    }
}

// Update Role (Set Admin)
export async function PUT(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const { targetUserId, familyId, role } = body; // role: 'admin' | 'member'

        if (!targetUserId || !familyId || !role) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

        const client = await db.connect();
        try {
             await client.query("BEGIN");

            // 1. Check requester is Admin
            const reqRole = await client.query("SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2", [user.id, familyId]);
            if (reqRole.rows.length === 0 || reqRole.rows[0].role !== 'admin') {
                await client.query("ROLLBACK");
                return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
            }

            // 2. Update Role
            await client.query("UPDATE family_members SET role = $1 WHERE user_id = $2 AND family_id = $3", [role, targetUserId, familyId]);

            await client.query("COMMIT");
            return NextResponse.json({ success: true });
        } catch (e) {
             await client.query("ROLLBACK");
             throw e;
        } finally {
            client.release();
        }
    } catch (e) {
        return NextResponse.json({ error: "Failed to update role" }, { status: 500 });
    }
}

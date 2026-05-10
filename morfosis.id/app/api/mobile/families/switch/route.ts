import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    
    try {
        const body = await req.json();
        const { familyId } = body;
        
        if (!familyId) return NextResponse.json({ error: "Family ID required" }, { status: 400 });

        // Verify membership
        const check = await db.query(
            "SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2",
            [user.id, familyId]
        );
        
        if (check.rows.length === 0) return NextResponse.json({ error: "Not a member" }, { status: 403 });

        // Update default
        await db.query(
            "UPDATE users SET default_family_id = $1 WHERE id = $2",
            [familyId, user.id]
        );
        
        return NextResponse.json({ success: true });
    } catch (error) {
        return NextResponse.json({ error: "Failed to switch family" }, { status: 500 });
    }
}

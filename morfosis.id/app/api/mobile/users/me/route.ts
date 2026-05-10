
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Return fresh user data
    return NextResponse.json(user);
}

export async function PATCH(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { name } = body;

        if (!name || typeof name !== 'string' || name.trim().length === 0) {
            return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }

        // Update user name in database
        const result = await db.query(
            'UPDATE users SET name = $1 WHERE id = $2 RETURNING *',
            [name.trim(), user.id]
        );
        const updatedUser = result.rows[0];

        return NextResponse.json(updatedUser);
    } catch (error) {
        console.error("Update user error:", error);
        return NextResponse.json({ error: "Failed to update profile" }, { status: 500 });
    }
}

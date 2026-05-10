
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { z } from "zod";

const TokenSchema = z.object({
    token: z.string().min(1),
    device_info: z.string().optional(),
});

// POST - Register or update a push token
export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const validated = TokenSchema.safeParse(body);

        if (!validated.success) {
            return NextResponse.json({ error: "Invalid token data" }, { status: 400 });
        }

        const { token, device_info } = validated.data;

        // Upsert token
        await db.query(`
            INSERT INTO push_tokens (user_id, token, device_info, updated_at)
            VALUES ($1, $2, $3, NOW())
            ON CONFLICT (token) 
            DO UPDATE SET user_id = EXCLUDED.user_id, device_info = EXCLUDED.device_info, updated_at = NOW()
        `, [user.id, token, device_info]);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Register push token error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

// DELETE - Remove a push token (e.g. on logout)
export async function DELETE(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const { searchParams } = new URL(req.url);
        const token = searchParams.get('token');

        if (!token) {
            return NextResponse.json({ error: "Token is required" }, { status: 400 });
        }

        await db.query(`DELETE FROM push_tokens WHERE token = $1 AND user_id = $2`, [token, user.id]);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Delete push token error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

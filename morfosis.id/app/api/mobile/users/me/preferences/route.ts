
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { z } from "zod";

const PreferenceSchema = z.object({
    notifications_enabled: z.boolean(),
});

// PUT - Update user preferences
export async function PUT(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    try {
        const body = await req.json();
        const validated = PreferenceSchema.safeParse(body);

        if (!validated.success) {
            return NextResponse.json({ error: "Invalid preference data" }, { status: 400 });
        }

        const { notifications_enabled } = validated.data;

        await db.query(`
            UPDATE users 
            SET notifications_enabled = $1, updated_at = NOW()
            WHERE id = $2
        `, [notifications_enabled, user.id]);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Update preference error:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

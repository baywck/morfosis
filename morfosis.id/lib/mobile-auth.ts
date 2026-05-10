import { NextRequest } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/lib/firebase-admin";

export async function getSessionUserFromHeader(req: NextRequest) {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }

    const token = authHeader.split(" ")[1];

    try {
        const decodedToken = await auth.verifyIdToken(token);
        if (!decodedToken || !decodedToken.email) return null;

        // Find user
        const res = await db.query("SELECT * FROM users WHERE email = $1", [decodedToken.email]);
        return res.rows[0] || null;
    } catch (error) {
        console.error("Token verification failed:", error);
        return null;
    }
}

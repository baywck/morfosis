import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import fs from "fs";
import path from "path";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const logoDir = path.join(process.cwd(), "public", "bank-logo");
        
        if (!fs.existsSync(logoDir)) {
            return NextResponse.json([]);
        }
        
        const files = fs.readdirSync(logoDir)
            .filter(file => /\.(png|jpg|jpeg|svg|webp)$/i.test(file))
            .map(filename => {
                const value = filename.replace(/\.[^/.]+$/, "");
                const label = value
                    .replace(/[_-]/g, " ")
                    .replace(/\b\w/g, l => l.toUpperCase());
                return {
                    value,
                    label,
                    filename
                };
            })
            .sort((a, b) => a.label.localeCompare(b.label));

        return NextResponse.json(files);
    } catch (error) {
        console.error("Fetch logos error:", error);
        return NextResponse.json({ error: "Failed to fetch logos" }, { status: 500 });
    }
}

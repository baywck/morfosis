
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const result = await db.query(
            "SELECT * FROM categories WHERE family_id = $1 OR family_id IS NULL ORDER BY type, name ASC",
            [user.default_family_id]
        );

        // Deduplicate: Prefer family-specific categories over global ones with same name & type
        const uniqueCategories = new Map();

        result.rows.forEach((cat: any) => {
            const key = `${cat.type}-${cat.name.trim().toLowerCase()}`;
            const existing = uniqueCategories.get(key);

            if (!existing) {
                uniqueCategories.set(key, cat);
            } else {
                // If current validation has family_id (custom) and existing is global (null), replace it
                if (cat.family_id && !existing.family_id) {
                    uniqueCategories.set(key, cat);
                }
            }
        });

        // Convert map back to array and sort
        const categories = Array.from(uniqueCategories.values()).sort((a: any, b: any) => {
            if (a.type !== b.type) return a.type.localeCompare(b.type);
            return a.name.localeCompare(b.name);
        });

        return NextResponse.json(categories);
    } catch (error) {
        return NextResponse.json({ error: "Failed to fetch categories" }, { status: 500 });
    }
}

// POST - Create new category
export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { name, type = 'expense', icon } = body;

        if (!name) {
            return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }

        const result = await db.query(`
            INSERT INTO categories (name, type, icon, family_id)
            VALUES ($1, $2, $3, $4)
            RETURNING *
        `, [name, type, icon || null, user.default_family_id]);

        return NextResponse.json({
            success: true,
            category: result.rows[0]
        });
    } catch (error) {
        console.error("Create category error:", error);
        return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
    }
}


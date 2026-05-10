import { NextRequest, NextResponse } from "next/server";
export const dynamic = 'force-dynamic';
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const result = await db.query(`
            SELECT 
                b.*,
                (SELECT COUNT(*) FROM budget_items bi WHERE bi.budget_id = b.id) as item_count,
                (SELECT COALESCE(SUM(planned_amount), 0) FROM budget_items bi WHERE bi.budget_id = b.id) as amount,
                (SELECT COALESCE(SUM(amount), 0) FROM transactions t WHERE t.budget_id = b.id AND t.type = 'expense') as spent
            FROM budgets b
            WHERE b.family_id = $1
            ORDER BY b.is_default DESC, b.start_date DESC
        `, [user.default_family_id]);
        return NextResponse.json(result.rows);
    } catch (error) {
        return NextResponse.json({ error: "Failed to fetch budgets" }, { status: 500 });
    }
}

// POST - Create new budget
export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { name, start_date, end_date, notes, items } = body;

        if (!name || !start_date || !end_date) {
            return NextResponse.json(
                { error: "Name, start_date, and end_date are required" },
                { status: 400 }
            );
        }

        // Insert budget
        const budgetRes = await db.query(`
            INSERT INTO budgets (family_id, name, start_date, end_date, notes)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id
        `, [user.default_family_id, name, start_date, end_date, notes || null]);

        const budgetId = budgetRes.rows[0].id;

        // Insert items with sort_order
        if (items && items.length > 0) {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                await db.query(`
                    INSERT INTO budget_items (budget_id, category_id, planned_amount, notes, sort_order)
                    VALUES ($1, $2, $3, $4, $5)
                `, [budgetId, item.category_id, item.planned_amount, item.notes || null, i]);
            }
        }

        return NextResponse.json({ success: true, id: budgetId });
    } catch (error) {
        console.error("Create budget error:", error);
        return NextResponse.json({ error: "Failed to create budget" }, { status: 500 });
    }
}

// PATCH - Set default budget
export async function PATCH(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const { budget_id } = body;

        if (!budget_id) {
            return NextResponse.json({ error: "budget_id is required" }, { status: 400 });
        }

        // Unset all defaults for this family
        await db.query(
            `UPDATE budgets SET is_default = false WHERE family_id = $1`,
            [user.default_family_id]
        );

        // Set new default
        await db.query(
            `UPDATE budgets SET is_default = true WHERE id = $1 AND family_id = $2`,
            [budget_id, user.default_family_id]
        );

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Set default budget error:", error);
        return NextResponse.json({ error: "Failed to set default budget" }, { status: 500 });
    }
}

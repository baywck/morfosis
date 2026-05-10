import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export const dynamic = 'force-dynamic';

// GET - Get budget detail with allocations
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    try {
        // Get budget
        const budgetRes = await db.query(
            `SELECT * FROM budgets WHERE id = $1 AND family_id = $2`,
            [id, user.default_family_id]
        );

        if (budgetRes.rowCount === 0) {
            return NextResponse.json({ error: "Budget not found" }, { status: 404 });
        }

        const budget = budgetRes.rows[0];

        // Get allocations with spent amount
        const itemsRes = await db.query(`
            SELECT 
                bi.id,
                bi.category_id,
                bi.planned_amount,
                bi.notes,
                bi.sort_order,
                c.name as category_name, 
                c.icon as category_icon, 
                c.type as category_type,
                COALESCE((
                    SELECT SUM(amount) 
                    FROM transactions t 
                    WHERE t.budget_id = $1 
                    AND t.category_id = bi.category_id
                    AND t.type = 'expense'
                ), 0) as spent_amount
            FROM budget_items bi
            JOIN categories c ON bi.category_id = c.id
            WHERE bi.budget_id = $1
            ORDER BY bi.sort_order ASC
        `, [id]);

        return NextResponse.json({
            ...budget,
            items: itemsRes.rows
        });
    } catch (error) {
        console.error("Get budget detail error:", error);
        return NextResponse.json({ error: "Failed to fetch budget" }, { status: 500 });
    }
}

// PUT - Update budget
export async function PUT(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    try {
        const body = await req.json();
        const { name, start_date, end_date, notes, items } = body;

        // Verify ownership
        const checkRes = await db.query(
            `SELECT id FROM budgets WHERE id = $1 AND family_id = $2`,
            [id, user.default_family_id]
        );

        if (checkRes.rowCount === 0) {
            return NextResponse.json({ error: "Budget not found" }, { status: 404 });
        }

        // Update budget
        await db.query(`
            UPDATE budgets 
            SET name = $1, start_date = $2, end_date = $3, notes = $4
            WHERE id = $5
        `, [name, start_date, end_date, notes || null, id]);

        // Replace items
        await db.query(`DELETE FROM budget_items WHERE budget_id = $1`, [id]);

        if (items && items.length > 0) {
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                await db.query(`
                    INSERT INTO budget_items (budget_id, category_id, planned_amount, notes, sort_order)
                    VALUES ($1, $2, $3, $4, $5)
                `, [id, item.category_id, item.planned_amount, item.notes || null, i]);
            }
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error("Update budget error:", error);
        return NextResponse.json({
            error: "Failed to update budget",
            details: error.message || String(error)
        }, { status: 500 });
    }
}

// DELETE - Delete budget
export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    try {
        // Verify ownership
        const checkRes = await db.query(
            `SELECT id FROM budgets WHERE id = $1 AND family_id = $2`,
            [id, user.default_family_id]
        );

        if (checkRes.rowCount === 0) {
            return NextResponse.json({ error: "Budget not found" }, { status: 404 });
        }

        // Delete budget (cascade will handle items)
        await db.query(`DELETE FROM budgets WHERE id = $1`, [id]);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Delete budget error:", error);
        return NextResponse.json({ error: "Failed to delete budget" }, { status: 500 });
    }
}

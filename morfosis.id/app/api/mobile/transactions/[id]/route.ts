import { NextRequest, NextResponse } from "next/server";
export const dynamic = 'force-dynamic';
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

// DELETE - Delete a transaction and reverse balance changes
export async function DELETE(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    try {
        // Get transaction details first
        const txResult = await db.query(`
            SELECT t.*, fa.family_id as account_family_id
            FROM transactions t
            LEFT JOIN financial_accounts fa ON t.account_id = fa.id
            WHERE t.id = $1
        `, [id]);

        if (txResult.rows.length === 0) {
            return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
        }

        const tx = txResult.rows[0];
        
        // Verify user has access (transaction belongs to user's family)
        if (tx.family_id !== user.default_family_id && tx.account_family_id !== user.default_family_id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
        }

        await db.query('BEGIN');

        // Reverse balance changes based on transaction type
        if (tx.type === 'expense') {
            // Expense decreased balance, so add it back
            await db.query(
                `UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`,
                [tx.amount, tx.account_id]
            );
        } else if (tx.type === 'income') {
            // Income increased balance, so subtract it
            await db.query(
                `UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`,
                [tx.amount, tx.account_id]
            );
        } else if (tx.type === 'transfer') {
            // Transfer: source decreased, target increased - reverse both
            await db.query(
                `UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`,
                [tx.amount, tx.account_id]
            );
            await db.query(
                `UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`,
                [tx.amount, tx.target_account_id]
            );
        }

        // Delete the transaction
        await db.query(`DELETE FROM transactions WHERE id = $1`, [id]);

        await db.query('COMMIT');

        return NextResponse.json({ success: true, message: "Transaction deleted and balances updated" });
    } catch (error: any) {
        await db.query('ROLLBACK');
        console.error("Mobile Transaction Delete Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

// GET - Get single transaction details
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;

    try {
        const result = await db.query(`
            SELECT 
                t.id,
                t.amount,
                t.transaction_date as date,
                t.description,
                t.type,
                t.category_id,
                t.account_id,
                t.target_account_id,
                t.budget_id as plan_id,
                json_build_object('id', c.id, 'name', c.name, 'icon', c.icon) as category,
                json_build_object('id', a.id, 'name', a.name) as account,
                json_build_object('id', ta.id, 'name', ta.name) as to_account
            FROM transactions t
            LEFT JOIN categories c ON t.category_id = c.id
            LEFT JOIN financial_accounts a ON t.account_id = a.id
            LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
            WHERE t.id = $1 AND (t.family_id = $2 OR a.family_id = $2)
        `, [id, user.default_family_id]);

        if (result.rows.length === 0) {
            return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
        }

        return NextResponse.json(result.rows[0]);
    } catch (error: any) {
        console.error("Mobile Transaction Get Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

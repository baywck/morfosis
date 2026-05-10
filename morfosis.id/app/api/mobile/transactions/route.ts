
import { NextRequest, NextResponse } from "next/server";
export const dynamic = 'force-dynamic';
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";
import { sendTransactionNotification } from "@/lib/notifications";
import { z } from "zod";

const TransactionSchema = z.object({
    amount: z.coerce.number().min(1),
    date: z.string().date(),
    description: z.string().optional(),
    type: z.enum(['income', 'expense', 'transfer']),
    category_id: z.string().uuid().optional().nullable(),
    account_id: z.string().uuid(),
    target_account_id: z.string().uuid().optional().nullable(),
    budget_id: z.string().uuid().optional().nullable(),
});

// GET - Fetch transactions for the user's default family
// GET - Fetch transactions for the user's default family
export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(req.url);
        const limit = parseInt(searchParams.get('limit') || '500');
        const search = searchParams.get('q') || '';
        const type = searchParams.get('type') || '';
        const budgetId = searchParams.get('plan_id') || searchParams.get('budget_id') || '';
        const accountId = searchParams.get('account_id') || '';
        const memberId = searchParams.get('member_id') || '';
        const startDate = searchParams.get('start_date') || '';
        const endDate = searchParams.get('end_date') || '';

        // Base Query Logic - Simplified to just transactions table
        let whereConditions = [`t.family_id = $1`];
        const values: any[] = [user.default_family_id];
        let paramCount = 1;
        let requiresJoinForFilter = false;

        if (search) {
            paramCount++;
            whereConditions.push(`(t.description ILIKE $${paramCount} OR c.name ILIKE $${paramCount} OR a.name ILIKE $${paramCount})`);
            values.push(`%${search}%`);
            requiresJoinForFilter = true;
        }

        if (type && type !== 'all') {
            paramCount++;
            whereConditions.push(`t.type = $${paramCount}`);
            values.push(type);
        }

        if (budgetId) {
            paramCount++;
            whereConditions.push(`t.budget_id = $${paramCount}`);
            values.push(budgetId);
        }

        if (accountId) {
            paramCount++;
            whereConditions.push(`(t.account_id = $${paramCount} OR t.target_account_id = $${paramCount})`);
            values.push(accountId);
        }

        if (memberId) {
            paramCount++;
            whereConditions.push(`(a.user_id = $${paramCount} OR ta.user_id = $${paramCount} OR t.created_by = $${paramCount})`);
            values.push(memberId);
            requiresJoinForFilter = true;
        }

        if (startDate) {
            paramCount++;
            whereConditions.push(`t.transaction_date >= $${paramCount}`);
            values.push(startDate);
        }

        if (endDate) {
            paramCount++;
            whereConditions.push(`t.transaction_date <= $${paramCount}`);
            values.push(endDate);
        }

        const whereClause = `WHERE ${whereConditions.join(' AND ')}`;

        const joinClause = `
            LEFT JOIN categories c ON t.category_id = c.id
            LEFT JOIN financial_accounts a ON t.account_id = a.id
            LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
            LEFT JOIN users u ON t.created_by = u.id
        `;

        // Main Data Query - Always needs joins for display names
        const dataQuery = `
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
                t.created_at,
                c.name as category_name,
                c.icon as category_icon,
                json_build_object('id', c.id, 'name', c.name, 'icon', c.icon) as category,
                json_build_object('id', a.id, 'name', a.name) as account,
                json_build_object('id', ta.id, 'name', ta.name) as to_account,
                json_build_object('id', u.id, 'name', u.name, 'image', u.image) as created_by
            FROM transactions t
            ${joinClause}
            ${whereClause}
            ORDER BY t.transaction_date DESC, t.created_at DESC
            LIMIT $${paramCount + 1}
        `;

        // Summary Query (Aggregates) - Optimized to remove joins if not needed
        // If searching or filtering by member, we MUST join.
        // If filtering by type, date, account, plan, we DON'T need joins (using IDs or direct cols).
        const summaryQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) as expense
            FROM transactions t
            ${requiresJoinForFilter ? joinClause : ''}
            ${whereClause}
        `;

        const includeSummary = searchParams.get('include_summary') !== 'false';
        const onlySummary = searchParams.get('only_summary') === 'true';

        let dataRes = { rows: [] };
        let summaryRes = { rows: [{ income: 0, expense: 0 }] };

        // 1. If NOT only_summary, execute Data Query
        if (!onlySummary) {
            dataRes = await db.query(dataQuery, [...values, limit]);
        }

        // 2. If includeSummary OR onlySummary, execute Summary Query
        if (includeSummary || onlySummary) {
            summaryRes = await db.query(summaryQuery, values);
        }

        const summaryData = summaryRes.rows[0] || { income: 0, expense: 0 };
        const income = Number(summaryData.income);
        const expense = Number(summaryData.expense);

        // Conditional Response
        if (onlySummary) {
            return NextResponse.json({
                summary: {
                    income,
                    expense,
                    balance: income - expense
                }
            });
        }

        return NextResponse.json({
            data: dataRes.rows,
            summary: includeSummary ? {
                income,
                expense,
                balance: income - expense
            } : undefined
        });

    } catch (error: any) {
        console.error("Mobile Transaction Fetch Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

// POST - Create new transaction
export async function POST(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    try {
        const body = await req.json();
        const validated = TransactionSchema.safeParse(body);

        if (!validated.success) {
            return NextResponse.json({ error: validated.error.flatten() }, { status: 400 });
        }

        const { amount, date, description, type, category_id, account_id, target_account_id, budget_id } = validated.data;

        await db.query('BEGIN');

        // Insert Transaction with family_id
        const insertRes = await db.query(`
            INSERT INTO transactions (amount, transaction_date, description, type, category_id, account_id, target_account_id, budget_id, family_id, created_by, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
            RETURNING id
        `, [amount, date, description, type, category_id, account_id, target_account_id, budget_id, user.default_family_id, user.id]);

        // Update Balances
        if (type === 'expense') {
            await db.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [amount, account_id]);
        } else if (type === 'income') {
            await db.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [amount, account_id]);
        } else if (type === 'transfer') {
            await db.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [amount, account_id]);
            await db.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [amount, target_account_id]);
        }

        await db.query('COMMIT');

        // Fire-and-forget notification
        sendTransactionNotification(
            user.default_family_id,
            user.id,
            { type, amount, description, userName: user.name || 'Family Member' }
        ).catch(err => console.error("Notification error:", err));

        return NextResponse.json({ success: true, id: insertRes.rows[0].id });
    } catch (error: any) {
        await db.query('ROLLBACK');
        console.error("Mobile Transaction Create Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}


import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSessionUserFromHeader } from "@/lib/mobile-auth";

export async function GET(req: NextRequest) {
    const user = await getSessionUserFromHeader(req);
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const budgetId = searchParams.get("budget_id");

    if (!budgetId || budgetId === 'unplanned') {
        return NextResponse.json([]); 
    }

    try {
        // Query matching getBudgetDetailAction logic
         const itemsRes = await db.query(`
             SELECT 
                bi.category_id as id,
                bi.planned_amount as planned,
                c.name, 
                c.icon, 
                c.type,
                COALESCE((
                    SELECT SUM(amount) 
                    FROM transactions t 
                    WHERE t.budget_id = $1 
                    AND t.category_id = bi.category_id
                    AND t.type = 'expense'
                ), 0) as spent
             FROM budget_items bi
             JOIN categories c ON bi.category_id = c.id
             WHERE bi.budget_id = $1
             ORDER BY bi.sort_order ASC
        `, [budgetId])
        
        return NextResponse.json(itemsRes.rows);
    } catch (e) {
        console.error(e);
        return NextResponse.json({ error: "Failed to fetch allocations" }, { status: 500 });
    }
}

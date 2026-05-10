
"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

// --- Schemas ---

const BudgetItemSchema = z.object({
  category_id: z.string().uuid(),
  planned_amount: z.coerce.number().min(0),
  notes: z.string().optional()
})

const BudgetSchema = z.object({
  name: z.string().min(1, "Name is required"),
  start_date: z.string().date(), // Validate as YYYY-MM-DD string
  end_date: z.string().date(),
  notes: z.string().optional(),
  items: z.array(BudgetItemSchema).optional()
})

// --- Actions ---

export async function getCategoriesAction() {
  const session = await auth()
  if (!session?.user?.id) return []

  const client = await pool.connect()
  try {
     const result = await client.query('SELECT * FROM categories ORDER BY type, name')
     return result.rows
  } finally {
    client.release()
  }
}

export async function getBudgetsAction() {
  const session = await auth()
  if (!session?.user?.id) return []

  // Ensure default family exists (similar to accounts logic, assuming user belongs to a family)
  // For simplicity, we'll fetch the user's active family first or just query by family_id if we had it in session
  // But strictly, we need to join or fetch the family.
  // Reusing the logic from accounts:
  const client = await pool.connect()
  try {
     const userResult = await client.query('SELECT default_family_id FROM users WHERE id = $1', [session.user.id])
     const defaultFamilyId = userResult.rows[0]?.default_family_id
     if (!defaultFamilyId) return []

     // Fetch budgets with total planned amount (sum of items)
     // and maybe realized amount (sum of transactions linked to this budget)
     // For now, let's just get the budget metadata + items count
     const result = await client.query(`
        SELECT 
            b.*,
            (SELECT COUNT(*) FROM budget_items bi WHERE bi.budget_id = b.id) as item_count,
            (SELECT COALESCE(SUM(planned_amount), 0) FROM budget_items bi WHERE bi.budget_id = b.id) as total_planned,
            (SELECT COALESCE(SUM(amount), 0) FROM transactions t WHERE t.budget_id = b.id AND t.type = 'expense') as total_spent
        FROM budgets b
        WHERE b.family_id = $1
        ORDER BY b.is_default DESC, b.start_date DESC
     `, [defaultFamilyId])

     return result.rows
  } finally {
    client.release()
  }
}

export async function setDefaultBudgetAction(budgetId: string) {
    const session = await auth()
    if (!session?.user?.id) throw new Error("Unauthorized")

    const client = await pool.connect()
    try {
        await client.query('BEGIN')
        
        // Check ownership/family through a join or similar, for now quick implementation:
        // 1. Get user's family
        const userResult = await client.query('SELECT default_family_id FROM users WHERE id = $1', [session.user.id])
        const defaultFamilyId = userResult.rows[0]?.default_family_id
        if (!defaultFamilyId) throw new Error("No family found")
        
        // 2. Unset all defaults for this family
        await client.query(`UPDATE budgets SET is_default = false WHERE family_id = $1`, [defaultFamilyId])
        
        // 3. Set new default
        await client.query(`UPDATE budgets SET is_default = true WHERE id = $1 AND family_id = $2`, [budgetId, defaultFamilyId])
        
        await client.query('COMMIT')
        revalidatePath("/budgets")
        return { success: true }
    } catch (e) {
        await client.query('ROLLBACK')
        console.error(e)
        return { success: false, error: "Failed to set default budget" }
    } finally {
        client.release()
    }
}

export async function getBudgetDetailAction(budgetId: string) {
    const session = await auth()
    if (!session?.user?.id) return null
  
    const client = await pool.connect()
    try {
       // Validate ownership logic here if needed (check family_id match)
       
       const budgetRes = await client.query(`SELECT * FROM budgets WHERE id = $1`, [budgetId])
       if (budgetRes.rowCount === 0) return null
       const budget = budgetRes.rows[0]

        const itemsRes = await client.query(`
             SELECT 
                bi.*, 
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
        `, [budgetId])

        const transactionsRes = await client.query(`
           SELECT t.*, c.name as category_name
           FROM transactions t
           LEFT JOIN categories c ON t.category_id = c.id
           WHERE t.budget_id = $1
           ORDER BY t.transaction_date DESC
        `, [budgetId])

        return {
            ...budget,
            items: itemsRes.rows,
            transactions: transactionsRes.rows
        }
     } finally {
       client.release()
     }
 }
 
 export async function createBudgetAction(formData: FormData) {
   const session = await auth()
   if (!session?.user?.id) throw new Error("Unauthorized")
 
   const rawData = {
       name: formData.get("name"),
       start_date: formData.get("start_date"),
       end_date: formData.get("end_date"),
       notes: formData.get("notes"),
   }
 
   // Parse Items
   const itemsJson = formData.get("items") as string
   const items = itemsJson ? JSON.parse(itemsJson) : []
 
   const validated = BudgetSchema.safeParse({ ...rawData, items })
 
   if (!validated.success) {
       console.error(validated.error)
       throw new Error("Invalid data")
   }
 
   const client = await pool.connect()
   try {
       await client.query('BEGIN')
 
       // Get Family
       const userResult = await client.query('SELECT default_family_id FROM users WHERE id = $1', [session.user.id])
       const defaultFamilyId = userResult.rows[0]?.default_family_id
       if (!defaultFamilyId) throw new Error("No family found")
 
       // Insert Budget
       const budgetRes = await client.query(`
           INSERT INTO budgets (family_id, name, start_date, end_date, notes)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id
       `, [defaultFamilyId, validated.data.name, validated.data.start_date, validated.data.end_date, validated.data.notes])
       
       const budgetId = budgetRes.rows[0].id
 
       // Insert Items with sort_order
       if (validated.data.items && validated.data.items.length > 0) {
           let sortOrder = 0
           for (const item of validated.data.items) {
                await client.query(`
                     INSERT INTO budget_items (budget_id, category_id, planned_amount, notes, sort_order)
                     VALUES ($1, $2, $3, $4, $5)
                `, [budgetId, item.category_id, item.planned_amount, item.notes, sortOrder++])
           }
       }
 
       await client.query('COMMIT')
       revalidatePath("/budgets")
       return { success: true, budgetId }
   } catch (e) {
       await client.query('ROLLBACK')
       console.error(e)
       return { success: false, error: "Failed to create budget" }
   } finally {
       client.release()
   }
 }
 
 export async function updateBudgetAction(budgetId: string, formData: FormData) {
     const session = await auth()
     if (!session?.user?.id) throw new Error("Unauthorized")
   
     const rawData = {
         name: formData.get("name"),
         start_date: formData.get("start_date"),
         end_date: formData.get("end_date"),
         notes: formData.get("notes"),
     }
     const itemsJson = formData.get("items") as string
     const items = itemsJson ? JSON.parse(itemsJson) : []
   
     const validated = BudgetSchema.safeParse({ ...rawData, items })
     if (!validated.success) throw new Error("Invalid data")
   
     const client = await pool.connect()
     try {
         await client.query('BEGIN')
   
         // Update Budget Info
         await client.query(`
             UPDATE budgets 
             SET name = $1, start_date = $2, end_date = $3, notes = $4
             WHERE id = $5
         `, [validated.data.name, validated.data.start_date, validated.data.end_date, validated.data.notes, budgetId])
   
         // Replace Items
         await client.query(`DELETE FROM budget_items WHERE budget_id = $1`, [budgetId])
   
         if (validated.data.items && validated.data.items.length > 0) {
             let sortOrder = 0
             for (const item of validated.data.items) {
                  await client.query(`
                       INSERT INTO budget_items (budget_id, category_id, planned_amount, notes, sort_order)
                       VALUES ($1, $2, $3, $4, $5)
                  `, [budgetId, item.category_id, item.planned_amount, item.notes, sortOrder++])
             }
         }
   
         await client.query('COMMIT')
         revalidatePath("/budgets")
         return { success: true }
    } catch (e) {
        await client.query('ROLLBACK')
        console.error(e)
        return { success: false, error: "Failed to update budget" }
    } finally {
        client.release()
    }
}

export async function deleteBudgetAction(budgetId: string) {
    const session = await auth()
    if (!session?.user?.id) throw new Error("Unauthorized")
    
    // Check role logic if needed (admin only?)

    const client = await pool.connect()
    try {
        await client.query(`DELETE FROM budgets WHERE id = $1`, [budgetId])
        revalidatePath("/budgets")
        return { success: true }
    } catch (e) {
        return { success: false, error: "Failed to delete budget" }
    } finally {
        client.release()
    }
}




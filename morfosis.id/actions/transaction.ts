
"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

// --- Schemas ---

const TransactionSchema = z.object({
  amount: z.coerce.number().min(1),
  date: z.string().date(), // YYYY-MM-DD
  description: z.string().optional(),
  type: z.enum(['income', 'expense', 'transfer']),
  category_id: z.string().uuid().optional(), // Optional for transfer? Or use a "Transfer" category?
  account_id: z.string().uuid(),
  target_account_id: z.string().uuid().optional().nullable(),
  budget_id: z.string().uuid().optional().nullable(),
})

// --- Actions ---

export async function getTransactionsAction() {
    const session = await auth()
    if (!session?.user?.id) return []
  
    const client = await pool.connect()
    try {
       const userResult = await client.query('SELECT default_family_id FROM users WHERE id = $1', [session.user.id])
       const defaultFamilyId = userResult.rows[0]?.default_family_id
       if (!defaultFamilyId) return []
  
       const result = await client.query(`
          SELECT 
            t.id,
            t.amount,
            t.transaction_date as date,
            t.description,
            t.type,
            t.category_id,
            t.account_id,
            t.target_account_id,
            t.budget_id,
            t.created_at,
            a.name as account_name,
            c.name as category_name,
            c.icon as category_icon,
            b.name as budget_name,
            ta.name as target_account_name
          FROM transactions t
          LEFT JOIN financial_accounts a ON t.account_id = a.id
          LEFT JOIN categories c ON t.category_id = c.id
          LEFT JOIN budgets b ON t.budget_id = b.id
          LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
          WHERE a.family_id = $1
          ORDER BY t.transaction_date DESC, t.created_at DESC
          LIMIT 100
       `, [defaultFamilyId])
  
       return result.rows
    } finally {
      client.release()
    }
}

export async function createTransactionAction(formData: FormData) {
    const session = await auth()
    if (!session?.user?.id) throw new Error("Unauthorized")
  
    const rawData = {
        amount: formData.get("amount"),
        date: formData.get("date"),
        description: formData.get("description"),
        type: formData.get("type"),
        category_id: formData.get("category_id") || undefined,
        account_id: formData.get("account_id"),
        target_account_id: formData.get("target_account_id") || null,
        budget_id: formData.get("budget_id") || null,
    }
  
    const validated = TransactionSchema.safeParse(rawData)
    if (!validated.success) {
        console.error(validated.error)
        throw new Error("Invalid data")
    }

    const { amount, date, description, type, category_id, account_id, target_account_id, budget_id } = validated.data

    if (type === 'transfer' && !target_account_id) {
        throw new Error("Target account is required for transfer")
    }

    const client = await pool.connect()
    try {
        await client.query('BEGIN')
  
        // 0. Get user's family_id
        const userResult = await client.query('SELECT default_family_id FROM users WHERE id = $1', [session.user.id])
        const familyId = userResult.rows[0]?.default_family_id

        if (!familyId) throw new Error("User has no default family")

        // 1. Insert Transaction
        const insertRes = await client.query(`
            INSERT INTO transactions (amount, transaction_date, description, type, category_id, account_id, target_account_id, budget_id, family_id, created_at)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
            RETURNING id
        `, [amount, date, description, type, category_id, account_id, target_account_id, budget_id, familyId])

        const newTransactionId = insertRes.rows[0].id

        // 2. Update Balances
        if (type === 'expense') {
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [amount, account_id])
        } else if (type === 'income') {
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [amount, account_id])
        } else if (type === 'transfer') {
            // Deduct from Source
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [amount, account_id])
            // Add to Target
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [amount, target_account_id])
        }
  
        await client.query('COMMIT')

        // Fetch the full object to return for optimistic UI
        const newTransactionResult = await client.query(`
           SELECT 
            t.id,
            t.amount,
            t.transaction_date as date,
            t.description,
            t.type,
            t.category_id,
            t.account_id,
            t.target_account_id,
            t.budget_id,
            t.created_at,
            a.name as account_name,
            c.name as category_name,
            c.icon as category_icon,
            b.name as budget_name,
            ta.name as target_account_name
          FROM transactions t
          LEFT JOIN financial_accounts a ON t.account_id = a.id
          LEFT JOIN categories c ON t.category_id = c.id
          LEFT JOIN budgets b ON t.budget_id = b.id
          LEFT JOIN financial_accounts ta ON t.target_account_id = ta.id
          WHERE t.id = $1
        `, [newTransactionId])

        revalidatePath("/transactions")
        revalidatePath("/accounts")
        revalidatePath("/budgets")
        revalidatePath("/")
        return { success: true, transaction: newTransactionResult.rows[0] }
    } catch (e) {
        await client.query('ROLLBACK')
        console.error(e)
        return { success: false, error: "Failed to create transaction" }
    } finally {
        client.release()
    }
}

export async function deleteTransactionAction(transactionId: string) {
    const session = await auth()
    if (!session?.user?.id) throw new Error("Unauthorized")

    const client = await pool.connect()
    try {
        await client.query('BEGIN')

        // Get transaction details first to revert balance
        const res = await client.query(`SELECT * FROM transactions WHERE id = $1`, [transactionId])
        if (res.rowCount === 0) throw new Error("Transaction not found")
        const t = res.rows[0]

        // Revert Balance
        if (t.type === 'expense') {
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [t.amount, t.account_id])
        } else if (t.type === 'income') {
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [t.amount, t.account_id])
        } else if (t.type === 'transfer') {
            await client.query(`UPDATE financial_accounts SET current_balance = current_balance + $1 WHERE id = $2`, [t.amount, t.account_id])
            if (t.target_account_id) {
                await client.query(`UPDATE financial_accounts SET current_balance = current_balance - $1 WHERE id = $2`, [t.amount, t.target_account_id])
            }
        }

        // Delete
        await client.query(`DELETE FROM transactions WHERE id = $1`, [transactionId])

        await client.query('COMMIT')
        revalidatePath("/transactions")
        revalidatePath("/accounts")
        revalidatePath("/budgets")
        revalidatePath("/")
        return { success: true }
    } catch (e) {
        await client.query('ROLLBACK')
        return { success: false, error: "Failed to delete transaction" }
    } finally {
        client.release()
    }
}

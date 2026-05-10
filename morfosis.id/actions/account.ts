"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const AccountSchema = z.object({
    name: z.string().min(1, "Name is required"),
    type: z.enum(['investment', 'e-wallet', 'cash', 'bank']),
    current_balance: z.coerce.number().default(0),
    logo: z.string().optional().nullable(),
})

export async function getAccountsAction() {
    const session = await auth()
    if (!session?.user?.id) return []
    const userId = session.user.id

    const client = await pool.connect()
    try {
        // Get user's default family
        const userRes = await client.query("SELECT default_family_id FROM users WHERE id = $1", [userId])
        const defaultFamilyId = userRes.rows[0]?.default_family_id

        if (!defaultFamilyId) return []

        const res = await client.query(`
            SELECT * FROM financial_accounts 
            WHERE family_id = $1 
            ORDER BY sort_order ASC, created_at DESC
        `, [defaultFamilyId])

        return res.rows
    } finally {
        client.release()
    }
}

export async function createAccountAction(formData: FormData) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }
    const userId = session.user.id

    const data = {
        name: formData.get("name"),
        type: formData.get("type"),
        current_balance: formData.get("current_balance"),
        logo: formData.get("logo"),
    }

    const validated = AccountSchema.safeParse(data)
    if (!validated.success) {
        return { error: validated.error.issues[0].message }
    }

    const client = await pool.connect()
    try {
        // Get user's default family
        const userRes = await client.query("SELECT default_family_id FROM users WHERE id = $1", [userId])
        const defaultFamilyId = userRes.rows[0]?.default_family_id

        if (!defaultFamilyId) return { error: "No family selected" }

        // Verify user is member of this family
        const memberCheck = await client.query(
            "SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2", 
            [userId, defaultFamilyId]
        )
        if (memberCheck.rowCount === 0) return { error: "Not authorized for this family" }

        await client.query(`
            INSERT INTO financial_accounts (name, type, current_balance, logo, family_id, user_id, created_at, updated_at, sort_order)
            VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW(), (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM financial_accounts WHERE family_id = $5))
        `, [validated.data.name, validated.data.type, validated.data.current_balance, validated.data.logo, defaultFamilyId, userId])

        revalidatePath("/accounts")
        return { success: true }
    } catch (e) {
        console.error(e)
        return { error: "Failed to create account" }
    } finally {
        client.release()
    }
}

export async function updateAccountAction(accountId: string, formData: FormData) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }
    const userId = session.user.id

    const data = {
        name: formData.get("name"),
        type: formData.get("type"),
        current_balance: formData.get("current_balance"),
        logo: formData.get("logo"),
    }

    const validated = AccountSchema.safeParse(data)
    if (!validated.success) {
        return { error: validated.error.issues[0].message }
    }

    const client = await pool.connect()
    try {
        // Verify ownership/access
        const accountRes = await client.query("SELECT family_id FROM financial_accounts WHERE id = $1", [accountId])
        if (accountRes.rowCount === 0) return { error: "Account not found" }
        const familyId = accountRes.rows[0].family_id

        const memberCheck = await client.query(
            "SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2", 
            [userId, familyId]
        )
        if (memberCheck.rowCount === 0) return { error: "Not authorized" }

        await client.query(`
            UPDATE financial_accounts 
            SET name = $1, type = $2, current_balance = $3, logo = $4, updated_at = NOW()
            WHERE id = $5
        `, [validated.data.name, validated.data.type, validated.data.current_balance, validated.data.logo, accountId])

        revalidatePath("/accounts")
        return { success: true }
    } catch (e) {
        console.error(e)
        return { error: "Failed to update account" }
    } finally {
        client.release()
    }
}

export async function deleteAccountAction(accountId: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }
    const userId = session.user.id

    const client = await pool.connect()
    try {
        // Verify ownership/access
        const accountRes = await client.query("SELECT family_id FROM financial_accounts WHERE id = $1", [accountId])
        if (accountRes.rowCount === 0) return { error: "Account not found" }
        const familyId = accountRes.rows[0].family_id

        const memberCheck = await client.query(
            "SELECT role FROM family_members WHERE user_id = $1 AND family_id = $2", 
            [userId, familyId]
        )
        
        // Ensure user is part of family (and maybe constrain to admin later, but for now allow members?)
        // Let's restrict delete to Admin only for safety, similar to family delete
        if (memberCheck.rowCount === 0 || memberCheck.rows[0].role !== 'admin') {
            return { error: "Unauthorized: Only admins can delete accounts" }
        }

        await client.query("DELETE FROM financial_accounts WHERE id = $1", [accountId])

        revalidatePath("/accounts")
        return { success: true }
    } catch (e) {
        console.error(e)
        return { error: "Failed to delete account" }
    } finally {
        client.release()
    }
}


export async function updateAccountOrderAction(items: { id: string, sort_order: number }[]) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }
    
    const client = await pool.connect()
    try {
        await client.query('BEGIN')
        
        for (const item of items) {
            await client.query(
                'UPDATE financial_accounts SET sort_order = $1 WHERE id = $2', 
                [item.sort_order, item.id]
            )
        }
        
        await client.query('COMMIT')
        revalidatePath("/accounts")
        return { success: true }
    } catch (e) {
        await client.query('ROLLBACK')
        console.error(e)
        return { error: "Failed to reorder accounts" }
    } finally {
        client.release()
    }
}

"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

export async function getFamiliesAction() {
    const session = await auth()
    if (!session?.user?.id) return []
    const userId = session.user.id

    const client = await pool.connect()
    try {
        // PRE-CHECK: Verify user still exists in database (handle stale sessions)
        const userExistsRes = await client.query("SELECT 1 FROM users WHERE id = $1", [userId])
        if (userExistsRes.rows.length === 0) {
            console.warn(`getFamiliesAction: Session user ${userId} not found in database. Stale session detected.`)
            return []
        }

        const fetchFamilies = async () => {
            return await client.query(`
            SELECT f.id, f.name, f.subscription_plan, fm.role,
                   CASE WHEN f.id = u.default_family_id THEN true ELSE false END as is_default
            FROM families f
            JOIN family_members fm ON f.id = fm.family_id
            JOIN users u ON u.id = fm.user_id
            WHERE fm.user_id = $1
            ORDER BY f.created_at ASC
        `, [userId])
        }

        let res = await fetchFamilies()

        // ORPHAN RESCUE: If no families found, create/switch to one
        if (res.rows.length === 0) {
            console.log("getFamiliesAction: User is orphan, rescuing...")
            await client.query("BEGIN")
            try {
                // 1. Try to find ANY existing membership (in case default_family_id was just wrong/null)
                const anyFamilyRes = await client.query(`
                SELECT family_id 
                FROM family_members 
                WHERE user_id = $1 
                ORDER BY joined_at ASC 
                LIMIT 1
            `, [userId])

                if (anyFamilyRes.rows.length > 0) {
                    const existingFamilyId = anyFamilyRes.rows[0].family_id
                    await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [existingFamilyId, userId])
                } else {
                    // 2. True Orphan: Create new family
                    const newFamilyName = `${session.user.name || "My"}'s Family`
                    const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [newFamilyName])
                    const newFamilyId = famRes.rows[0].id

                    await client.query("INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')", [newFamilyId, userId])
                    await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [newFamilyId, userId])
                }
                await client.query("COMMIT")
            } catch (e) {
                await client.query("ROLLBACK")
                console.error("Rescue logic error:", e)
                throw e
            }

            // Refetch after rescue
            res = await fetchFamilies()
        }

        console.log("getFamiliesAction result:", res.rows)
        return res.rows
    } finally {
        client.release()
    }
}

export async function switchFamilyAction(familyId: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    const client = await pool.connect()
    try {
        // Verify membership
        const check = await client.query(
            "SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2",
            [session.user.id, familyId]
        )

        if (check.rows.length === 0) return { error: "Not a member of this family" }

        // Update default
        await client.query(
            "UPDATE users SET default_family_id = $1 WHERE id = $2",
            [familyId, session.user.id]
        )

        revalidatePath("/")
        return { success: true }
    } finally {
        client.release()
    }
}

export async function createFamilyAction(name: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    if (!name || name.length < 2) return { error: "Invalid name" }

    const client = await pool.connect()
    try {
        await client.query("BEGIN")

        // Create Family
        const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [name])
        const familyId = famRes.rows[0].id

        // Add Member (Admin)
        await client.query("INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')", [familyId, session.user.id])

        // Set as Default
        await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [familyId, session.user.id])

        await client.query("COMMIT")
        revalidatePath("/")
        return { success: true, familyId }
    } catch (e) {
        await client.query("ROLLBACK")
        console.error(e)
        return { error: "Failed to create family" }
    } finally {
        client.release()
    }
}

export async function getCurrentUserRoleAction() {
    const session = await auth()
    if (!session?.user?.id) return null

    const client = await pool.connect()
    try {
        // Get role in default family
        // We join users to get default_family_id, then check family_members
        const res = await client.query(`
            SELECT fm.role 
            FROM family_members fm
            JOIN users u ON fm.family_id = u.default_family_id
            WHERE fm.user_id = $1 AND u.id = $1
        `, [session.user.id])

        if (res.rows.length === 0) return null
        return res.rows[0].role as "admin" | "member"
    } catch (e) {
        console.error("getCurrentUserRoleAction error", e)
        return null
    } finally {
        client.release()
    }
}

export async function getFamilyMembersAction() {
    const session = await auth()
    if (!session?.user?.id) return []

    const client = await pool.connect()
    try {
        const res = await client.query(`
            SELECT u.id, u.name, u.email, u.image, fm.role
            FROM family_members fm
            JOIN users u ON fm.user_id = u.id
            WHERE fm.family_id = (SELECT default_family_id FROM users WHERE id = $1)
            ORDER BY 
                CASE WHEN fm.role = 'admin' THEN 0 ELSE 1 END,
                u.name ASC
        `, [session.user.id])

        return res.rows
    } catch (e) {
        console.error("getFamilyMembersAction error", e)
        return []
    } finally {
        client.release()
    }
}

export async function updateMemberRoleAction(userId: string, role: "admin" | "member") {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    const client = await pool.connect()
    try {
        await client.query("BEGIN")

        // Check if current user is admin of their default family
        const adminCheck = await client.query(`
            SELECT 1 FROM family_members fm
            JOIN users u ON fm.family_id = u.default_family_id
            WHERE fm.user_id = $1 AND u.id = $1 AND fm.role = 'admin'
        `, [session.user.id])

        if (adminCheck.rows.length === 0) {
            await client.query("ROLLBACK")
            return { error: "Unauthorized: Admin access required" }
        }

        // Update target user role in that same family
        // We need the family ID first to be safe
        const familyRes = await client.query("SELECT default_family_id FROM users WHERE id = $1", [session.user.id])
        const familyId = familyRes.rows[0]?.default_family_id

        if (!familyId) {
            await client.query("ROLLBACK")
            return { error: "No active family" }
        }

        await client.query(`
            UPDATE family_members 
            SET role = $1 
            WHERE family_id = $2 AND user_id = $3
        `, [role, familyId, userId])

        await client.query("COMMIT")
        revalidatePath("/family")
        return { success: true }
    } catch (e) {
        await client.query("ROLLBACK")
        console.error("updateMemberRoleAction error", e)
        return { error: "Failed to update role" }
    } finally {
        client.release()
    }
}

export async function removeMemberAction(userId: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    const client = await pool.connect()
    try {
        await client.query("BEGIN")

        // Check if current user is admin
        const adminCheck = await client.query(`
            SELECT 1 FROM family_members fm
            JOIN users u ON fm.family_id = u.default_family_id
            WHERE fm.user_id = $1 AND u.id = $1 AND fm.role = 'admin'
        `, [session.user.id])

        if (adminCheck.rows.length === 0) {
            await client.query("ROLLBACK")
            return { error: "Unauthorized: Admin access required" }
        }

        // Get family ID
        const familyRes = await client.query("SELECT default_family_id FROM users WHERE id = $1", [session.user.id])
        const familyId = familyRes.rows[0]?.default_family_id

        // Cannot remove yourself (use leave family instead? or allow it?)
        if (userId === session.user.id) {
            await client.query("ROLLBACK")
            return { error: "Cannot remove yourself" }
        }

        // Remove from family_members
        await client.query(`
            DELETE FROM family_members 
            WHERE family_id = $1 AND user_id = $2
        `, [familyId, userId])

        // Also unset their default_family_id if it was this family
        await client.query(`
            UPDATE users 
            SET default_family_id = NULL 
            WHERE id = $1 AND default_family_id = $2
        `, [userId, familyId])

        await client.query("COMMIT")
        revalidatePath("/family")
        return { success: true }
    } catch (e) {
        await client.query("ROLLBACK")
        console.error("removeMemberAction error", e)
        return { error: "Failed to remove member" }
    } finally {
        client.release()
    }
}

export async function ensureUserHasFamilyAction() {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    const client = await pool.connect()
    try {
        console.log("ensureUserHasFamilyAction: Checking for user", session.user.id)
        await client.query("BEGIN")

        // PRE-CHECK: Verify user still exists in database (handle stale sessions)
        const userExistsRes = await client.query("SELECT 1 FROM users WHERE id = $1", [session.user.id])
        if (userExistsRes.rows.length === 0) {
            console.warn(`ensureUserHasFamilyAction: Session user ${session.user.id} not found in database. Stale session detected.`)
            await client.query("ROLLBACK")
            return { error: "User not found" }
        }

        // 1. Check if user already has a default family
        const userRes = await client.query("SELECT default_family_id, name FROM users WHERE id = $1", [session.user.id])
        const defaultFamilyId = userRes.rows[0]?.default_family_id

        console.log("ensureUserHasFamilyAction: defaultFamilyId", defaultFamilyId)

        if (defaultFamilyId) {
            // Optional: Validate that they are still a member of this default family?
            // Ideally yes, but let's assume they are unless removed (which sets default to NULL)
            // Let's safe check:
            const memberCheck = await client.query("SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2", [session.user.id, defaultFamilyId])
            if (memberCheck.rows.length > 0) {
                await client.query("ROLLBACK")
                console.log("ensureUserHasFamilyAction: User has valid family, exiting")
                return { success: true } // All good
            }
            // If not member (data inconsistency?), treat as orphan
            console.log("ensureUserHasFamilyAction: User has default_family_id but NOT a member (Inconsistency detected)")
        }

        console.log("ORPHAN DETECTED: Finding or creating family for user", session.user.id)

        // 2. Check if member of ANY family
        const anyFamilyRes = await client.query(`
            SELECT family_id 
            FROM family_members 
            WHERE user_id = $1 
            ORDER BY created_at ASC 
            LIMIT 1
        `, [session.user.id])

        if (anyFamilyRes.rows.length > 0) {
            const existingFamilyId = anyFamilyRes.rows[0].family_id
            console.log("ensureUserHasFamilyAction: Found existing family, switching to", existingFamilyId)

            await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [existingFamilyId, session.user.id])
            await client.query("COMMIT")
            return { success: true, switched: true }
        }

        // 3. True Orphan: Create new family
        const newFamilyName = `${session.user.name || "My"}'s Family`
        console.log("ensureUserHasFamilyAction: True orphan, creating new family:", newFamilyName)

        // Create Family
        const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [newFamilyName])
        const newFamilyId = famRes.rows[0].id

        // Add Member (Admin)
        await client.query("INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')", [newFamilyId, session.user.id])

        // Set as Default
        await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [newFamilyId, session.user.id])

        // Create Default Cash Account (New addition for completeness)
        await client.query(`
            INSERT INTO financial_accounts (name, type, current_balance, family_id, user_id, sort_order)
            VALUES ('Cash', 'cash', 0, $1, $2, 0)
        `, [newFamilyId, session.user.id]);

        await client.query("COMMIT")
        revalidatePath("/")
        return { success: true, created: true }

    } catch (e) {
        await client.query("ROLLBACK")
        console.error("ensureUserHasFamilyAction error", e)
        return { error: "Failed to ensure family" }
    } finally {
        client.release()
    }
}

export async function deleteFamilyAction(familyId: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }
    const userId = session.user.id

    const client = await pool.connect()
    try {
        await client.query("BEGIN")

        // 1. Verify user is admin of target family
        const roleCheck = await client.query(`
            SELECT role FROM family_members 
            WHERE user_id = $1 AND family_id = $2
        `, [userId, familyId])

        if (roleCheck.rows.length === 0 || roleCheck.rows[0].role !== 'admin') {
            await client.query("ROLLBACK")
            return { error: "Unauthorized: You must be an admin to delete this family" }
        }

        // 2. Count families (Must be > 1 to allow deletion)
        const countRes = await client.query(`
            SELECT COUNT(*) as count FROM family_members WHERE user_id = $1
        `, [userId])

        if (parseInt(countRes.rows[0].count) <= 1) {
            await client.query("ROLLBACK")
            return { error: "Cannot delete your only family" }
        }

        // 3. Handle default family switch if needed
        const userRes = await client.query("SELECT default_family_id FROM users WHERE id = $1", [userId])
        if (userRes.rows[0].default_family_id === familyId) {
            // Switch to another family (any other)
            const otherFamily = await client.query(`
                SELECT family_id FROM family_members 
                WHERE user_id = $1 AND family_id != $2 
                LIMIT 1
             `, [userId, familyId])

            if (otherFamily.rows.length > 0) {
                await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [otherFamily.rows[0].family_id, userId])
            } else {
                await client.query("ROLLBACK")
                return { error: "Cannot find another family to switch to" }
            }
        }

        // 4. Delete Family (and members manually to be safe)
        await client.query("DELETE FROM family_members WHERE family_id = $1", [familyId])
        await client.query("DELETE FROM families WHERE id = $1", [familyId])

        await client.query("COMMIT")
        revalidatePath("/")
        return { success: true }

    } catch (e) {
        await client.query("ROLLBACK")
        console.error("deleteFamilyAction error", e)
        return { error: "Failed to delete family" }
    } finally {
        client.release()
    }
}

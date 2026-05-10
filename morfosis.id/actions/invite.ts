"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { randomBytes } from "crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const InviteSchema = z.object({
  email: z.string().email().optional(),
})

export async function createInviteAction({ email, familyId }: { email?: string, familyId: string }) {
  const session = await auth()
  
  if (!session?.user?.id) {
    return { error: "Not authenticated" }
  }

  if (!familyId) {
      return { error: "Family ID required" }
  }

  const client = await pool.connect()
  try {
     // Verify membership
     const check = await client.query("SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2", [session.user.id, familyId])
     if (check.rows.length === 0) return { error: "Not a member of this family" }
     
    // Validate email if provided
    if (email) {
        const parsed = InviteSchema.safeParse({ email })
        if (!parsed.success) return { error: "Invalid email" }
        
        // Create specific invite
        const token = randomBytes(32).toString("hex")
        const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
        
        await client.query(
            "INSERT INTO invitations (email, token, family_id, inviter_id, expires_at) VALUES ($1, $2, $3, $4, $5)",
            [email, token, familyId, session.user.id, expires]
        )
        
        // Mock Email
        const link = `${process.env.AUTH_URL || "http://localhost:3000"}/register?invite=${token}`
        console.log(`[MOCK EMAIL] Invite sent to ${email}: ${link}`)
        
        return { success: true, message: "Invitation sent!" }
    } else {
        // Generic Link (Copy Link)
        // Check if valid generic invite exists
        const existing = await client.query(
            "SELECT token FROM invitations WHERE family_id = $1 AND email IS NULL AND expires_at > NOW() AND status = 'pending' LIMIT 1",
            [familyId]
        )
        
        let token: string;
        if (existing.rows.length > 0) {
            token = existing.rows[0].token
        } else {
            token = randomBytes(32).toString("hex")
            const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days for generic link
            
             await client.query(
                "INSERT INTO invitations (token, family_id, inviter_id, expires_at) VALUES ($1, $2, $3, $4)",
                [token, familyId, session.user.id, expires]
            )
        }
        
        const link = `${process.env.AUTH_URL || "http://localhost:3000"}/join/${token}`
        return { success: true, link }
    }

  } catch (error) {
    console.error("Invite error:", error)
    return { error: "Failed to create invitation" }
  } finally {
    client.release()
  }
}
// ... (existing code)

export async function getInviteDetailsAction(token: string) {
    const client = await pool.connect()
    try {
        console.log("getInviteDetailsAction token:", token)
        console.log("DB URL Set:", !!process.env.DATABASE_URL)
        
        const session = await auth()
        const userId = session?.user?.id

        const res = await client.query(`
            SELECT 
                f.name as family_name, 
                u.name as inviter_name, 
                i.email,
                f.id as family_id,
                EXISTS (
                    SELECT 1 FROM family_members fm 
                    WHERE fm.family_id = f.id AND fm.user_id = $2
                ) as is_member
            FROM invitations i
            JOIN families f ON i.family_id = f.id
            LEFT JOIN users u ON i.inviter_id = u.id
            WHERE i.token = $1 AND i.expires_at > NOW() AND i.status = 'pending'
        `, [token, userId])
        
        console.log("getInviteDetailsAction rows:", res.rows.length)
        
        if (res.rows.length === 0) return null
        return res.rows[0]
    } catch (e) {
        console.error("getInviteDetailsAction error:", e)
        return null
    } finally {
        client.release()
    }
}

export async function joinFamilyAction(token: string) {
    const session = await auth()
    if (!session?.user?.id) return { error: "Not authenticated" }

    const client = await pool.connect()
    try {
        console.log("JOIN FAMILY ACTION STARTED", token)
        await client.query("BEGIN")

        // 1. Validate Token
        const googleRes = await client.query(`
            SELECT i.family_id, i.email, f.name as family_name
            FROM invitations i
            JOIN families f ON i.family_id = f.id
            WHERE i.token = $1 AND i.expires_at > NOW() AND i.status = 'pending'
            FOR UPDATE OF i
        `, [token])

        if (googleRes.rows.length === 0) {
             console.log("INVALID TOKEN OR EXPIRED")
             await client.query("ROLLBACK")
             return { error: "Invalid or expired invitation" }
        }
        
        const invite = googleRes.rows[0]
        console.log("INVITE FOUND", invite)

        // 2. Check if already member
        const memberCheck = await client.query(
            "SELECT 1 FROM family_members WHERE user_id = $1 AND family_id = $2",
            [session.user.id, invite.family_id]
        )
        
        if (memberCheck.rows.length > 0) {
             console.log("ALREADY MEMBER - SWITCHING DEFAULT")
             await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [invite.family_id, session.user.id])
             await client.query("COMMIT")
             return { success: true, alreadyMember: true, familyName: invite.family_name }
        }

        // 3. Check Email (if specific)
        if (invite.email && invite.email !== session.user.email) {
             await client.query("ROLLBACK")
             return { error: "This invitation is for a different email address" }
        }

        // 4. Add Member
        await client.query(
            "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'member')",
            [invite.family_id, session.user.id]
        )
        
        // 5. Update Invitation (if specific)
        if (invite.email) {
            await client.query("UPDATE invitations SET status = 'accepted' WHERE token = $1", [token])
        }

        // 6. Switch to the new family
        console.log("UPDATING DEFAULT FAMILY TO", invite.family_id)
        await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [invite.family_id, session.user.id])

        await client.query("COMMIT")
        console.log("COMMIT SUCCESS")
        revalidatePath("/")
        return { success: true, familyName: invite.family_name }

    } catch (e) {
        await client.query("ROLLBACK")
        console.error(e)
        return { error: "Failed to join family" }
    } finally {
        client.release()
    }
}

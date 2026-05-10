"use server"

import { Pool } from "@neondatabase/serverless"
import { z } from "zod"
// Removed randomBytes, hash
import { redirect } from "next/navigation"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const RegisterSchema = z.object({
  // Email and name come from token, but we can validate what client sent matches or just use token data
  token: z.string().min(1),
  inviteToken: z.string().optional(),
})

export async function registerAction(formData: FormData) {
  const token = formData.get("token") as string
  // Convert null to undefined for optional field
  const inviteToken = formData.get("inviteToken") || undefined

  const parsed = RegisterSchema.safeParse({ token, inviteToken })

  if (!parsed.success) {
    return { error: "Invalid input" }
  }

  const { token: idToken, inviteToken: inviteRef } = parsed.data

  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    // Verify Token
    const { auth: adminAuth } = await import("@/lib/firebase-admin");
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const { uid, email, name, picture } = decodedToken;

    if (!email) {
      await client.query("ROLLBACK")
      return { error: "Email required in token" }
    }

    // Check existing user
    const existing = await client.query("SELECT * FROM users WHERE email = $1", [email])
    if (existing.rows.length > 0) {
      await client.query("ROLLBACK")
      return { error: "User already exists" }
    }

    // Check for invitation
    let familyId = null;
    let role = 'admin'; // Default role for new family creators

    if (inviteRef) {
      // Find Invite (generic or specific)
      const inviteRes = await client.query("SELECT * FROM invitations WHERE token = $1", [inviteRef])
      if (inviteRes.rows.length > 0) {
        const invite = inviteRes.rows[0]
        // If email specific, check match. If generic (email is null), accept it.
        if (!invite.email || invite.email === email) {
          familyId = invite.family_id
          role = 'member' // Joiners are members
          // Update invite status? Generic links shouldn't be 'accepted' and closed. Specific ones should.
          if (invite.email) {
            await client.query("UPDATE invitations SET status = 'accepted' WHERE id = $1", [invite.id])
          }
        }
      }
    }

    // Create Family if not joining one
    if (!familyId) {
      const famName = name ? `${name}'s Family` : "My Family"
      const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [famName])
      familyId = famRes.rows[0].id
    }

    // Create User with default_family_id
    // No password storage
    const userRes = await client.query(
      "INSERT INTO users (name, email, image, default_family_id, role) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      [name || email.split('@')[0], email, picture, familyId, role]
    )
    const userId = userRes.rows[0].id

    // Insert into family_members
    await client.query(
      "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, $3)",
      [familyId, userId, role]
    )

    // Link Account (Firebase)
    // We store the firebase UID
    await client.query(
      "INSERT INTO accounts (userid, type, provider, provideraccountid, access_token, id_token, token_type, expires_at) VALUES ($1, 'oauth', 'firebase', $2, 'firebase-token', $3, 'Bearer', $4)",
      [userId, uid, idToken, Math.floor(Date.now() / 1000) + 3600]
    )

    await client.query("COMMIT")
    return { success: true }
  } catch (err) {
    if (client) await client.query("ROLLBACK")
    console.error("Register Action Error:", err)
    return { error: "Registration failed" }
  } finally {
    client.release()
  }
}

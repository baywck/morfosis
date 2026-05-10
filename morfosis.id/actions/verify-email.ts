"use server"

import { Pool } from "@neondatabase/serverless"
import { redirect } from "next/navigation"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

export async function verifyEmailAction(token: string) {
    const client = await pool.connect()
    try {
        // Find user with this token (we need to store token in DB, or use a JWT approach)
        // For this simple implementation, let's assume we used a `verification_tokens` table 
        // OR we can simple put a "pending" status on user?
        // Standard NextAuth strategy uses `verification_tokens` table but that is for magic links usually.
        // For custom Credentials registration, we need our own verification logic.
        
        // Let's implement a simple approach: We should have stored a token in the user record or a separate table.
        // But in registerAction I didn't store a token!
        // I need to update registerAction to store a token.
        // And update Schema to have verification_token on Users table? Or use the verification_tokens table?
        // verification_tokens table is (identifier, token, expires).
        
        // Check for valid token
        const res = await client.query("SELECT * FROM verification_tokens WHERE token = $1 AND expires > NOW()", [token])
        
        if (res.rows.length === 0) {
            return { error: "Invalid or expired token" }
        }
        
        const { identifier: email } = res.rows[0]
        
        // Update User
        // Note: "emailVerified" column was created with quotes, so we must quote it here.
        await client.query('UPDATE users SET "emailVerified" = NOW() WHERE email = $1', [email])
        
        // Delete token
        await client.query("DELETE FROM verification_tokens WHERE token = $1", [token])
        
        return { success: true }
    } catch (err) {
        console.error("Verification Error:", err)
        return { error: "Verification failed" }
    } finally {
        client.release()
    }
}

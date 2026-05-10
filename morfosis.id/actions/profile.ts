"use server"

import { auth } from "@/auth"
import { Pool } from "@neondatabase/serverless"
import { revalidatePath } from "next/cache"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const ProfileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
})

export async function updateProfileAction(formData: FormData) {
  const session = await auth()
  if (!session?.user?.email) {
    return { error: "Not authenticated" }
  }

  const name = formData.get("name")
  
  const parsed = ProfileSchema.safeParse({ name })
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors.name?.[0] || "Invalid input" }
  }

  const newName = parsed.data.name
  const client = await pool.connect()

  try {
    await client.query("UPDATE users SET name = $1 WHERE email = $2", [newName, session.user.email])
    revalidatePath("/")
    revalidatePath("/profile")
    return { success: true }
  } catch (error) {
    console.error("Profile update error:", error)
    return { error: "Failed to update profile" }
  } finally {
    client.release()
  }
}

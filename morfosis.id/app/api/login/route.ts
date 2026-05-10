import { NextResponse } from 'next/server';
import { Pool } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { z } from "zod";

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string()
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = LoginSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    const { email, password } = result.data;
    const client = await pool.connect();
    
    try {
        const res = await client.query("SELECT * FROM users WHERE email = $1", [email]);
        const user = res.rows[0];

        if (!user || !user.password) {
             return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
        }

        const match = await bcrypt.compare(password, user.password);
        if (!match) {
             return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
        }

        // Return user info (excluding password)
        const { password: _, ...userInfo } = user;
        
        // In a real mobile app, you would issue a JWT here. 
        // For this demo, we'll return the user info which implies success.
        return NextResponse.json({ user: userInfo });
    } finally {
        client.release();
    }
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

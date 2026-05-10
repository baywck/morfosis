import NextAuth from "next-auth"
import Google from "next-auth/providers/google"
import Credentials from "next-auth/providers/credentials"
import { Pool } from "@neondatabase/serverless"
import PostgresAdapter from "@auth/pg-adapter"
import bcrypt from "bcryptjs"
import { z } from "zod"

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

import { authConfig } from "./auth.config"

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PostgresAdapter(pool),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    }),
    Credentials({
      async authorize(credentials) {
        // Validation: Expect a `token` (Firebase ID Token)
        const parsedCredentials = z
          .object({ token: z.string() })
          .safeParse(credentials);

        if (parsedCredentials.success) {
          const { token } = parsedCredentials.data;

          try {
            // Verify the ID token using Firebase Admin SDK
            const { auth: adminAuth } = await import("./lib/firebase-admin");
            const decodedToken = await adminAuth.verifyIdToken(token);
            const { uid, email, name, picture } = decodedToken;

            if (!email) return null;

            const client = await pool.connect();
            try {
              // Check if user exists in our DB
              const result = await client.query("SELECT * FROM users WHERE email = $1", [email]);
              let user = result.rows[0];

              if (!user) {
                await client.query("BEGIN");
                try {
                  // 1. Create user
                  const newUserRes = await client.query(
                    "INSERT INTO users (name, email, image, role, created_at) VALUES ($1, $2, $3, 'member', NOW()) RETURNING *",
                    [name || email.split('@')[0], email, picture]
                  );
                  user = newUserRes.rows[0];

                  // 2. Check for invitations OR Create Default Family
                  const inviteRes = await client.query(
                    "SELECT family_id FROM invitations WHERE email = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
                    [email]
                  );

                  let familyId;
                  if (inviteRes.rows.length > 0) {
                    familyId = inviteRes.rows[0].family_id;
                    // Add as member
                    await client.query(
                      "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'member')",
                      [familyId, user.id]
                    );
                    // Update invite
                    await client.query(
                      "UPDATE invitations SET status = 'accepted' WHERE email = $1 AND family_id = $2",
                      [email, familyId]
                    );
                  } else {
                    // Create family
                    const firstName = name ? name.split(' ')[0] : 'My';
                    const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [`${firstName}'s Family`]);
                    familyId = famRes.rows[0].id;
                    // Add as admin
                    await client.query(
                      "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')",
                      [familyId, user.id]
                    );
                  }

                  // 3. Update user with default_family_id
                  await client.query("UPDATE users SET default_family_id = $1 WHERE id = $2", [familyId, user.id]);
                  user.default_family_id = familyId;

                  // 4. Link Account (Firebase)
                  await client.query(
                    "INSERT INTO accounts (userid, type, provider, provideraccountid, access_token, id_token, token_type, expires_at) VALUES ($1, 'oauth', 'firebase', $2, 'firebase-token', $3, 'Bearer', $4)",
                    [user.id, uid, token, Math.floor(Date.now() / 1000) + 3600]
                  );

                  await client.query("COMMIT");
                  console.log(`Created new user and family from Firebase: ${email}`);
                } catch (trError) {
                  await client.query("ROLLBACK");
                  throw trError;
                }
              }

              return user;

            } finally {
              client.release();
            }
          } catch (error) {
            console.error("Firebase token verification failed:", error);
            return null;
          }
        }
        return null;
      },
    }),
  ],
  callbacks: {
    async session({ session, token }) {
      if (token.sub && session.user) {
        // Optional: Check if user exists in DB on session creation/refresh
        // This is a safety measure against deleted users with valid JWTs
        /*
        const client = await pool.connect();
        try {
          const res = await client.query("SELECT 1 FROM users WHERE id = $1", [token.sub]);
          if (res.rows.length === 0) return session; // User gone, session invalid
        } finally {
          client.release();
        }
        */
        session.user.id = token.sub;
      }
      if (token.name && session.user) {
        session.user.name = token.name;
      }
      return session;
    },
    async jwt({ token, trigger, session }) {
      if (trigger === "update" && session?.name) {
        token.name = session.name;
      }
      return token;
    }
  }
})

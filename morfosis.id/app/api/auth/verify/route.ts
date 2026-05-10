import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/firebase-admin"; // Use the exported 'auth' from firebase-admin.ts
import { db } from "@/lib/db";

export async function POST(req: NextRequest) {
    try {
        const { token } = await req.json();

        if (!token) {
            return NextResponse.json({ error: "Missing token" }, { status: 400 });
        }

        let email, name, picture, uid;

        try {
            const decodedToken = await auth.verifyIdToken(token);
            email = decodedToken.email;
            name = decodedToken.name;
            picture = decodedToken.picture;
            uid = decodedToken.uid;
        } catch (e) {
            console.error("Firebase Verification Error:", e);
            return NextResponse.json({ error: "Invalid token" }, { status: 401 });
        }

        // Fallback if no email (e.g. anonymous auth, though we enforced email/google)
        if (!email) {
            return NextResponse.json({ error: "Email missing from token" }, { status: 400 });
        }



        // Check if user exists
        let userRes = await db.query("SELECT * FROM users WHERE email = $1", [email]);
        let user = userRes.rows[0];

        if (!user) {
            console.log("Creating new user for:", email);

            const client = await db.connect();
            try {
                await client.query("BEGIN");

                // 1. Create User
                const insertUserQuery = `
                INSERT INTO users (name, email, image, "emailVerified", role) 
                VALUES ($1, $2, $3, NOW(), 'member') 
                RETURNING *
            `;
                const userRes = await client.query(insertUserQuery, [name, email, picture || null]);
                user = userRes.rows[0];

                // 2. Link Account (Firebase)
                const insertAccountQuery = `
                INSERT INTO accounts (userid, type, provider, provideraccountid, access_token, id_token, token_type, expires_at)
                VALUES ($1, 'oauth', 'firebase', $2, 'firebase-token', $3, 'Bearer', $4)
            `;
                // Use 1 hour expiration for simplicity or extract exp
                await client.query(insertAccountQuery, [user.id, uid, token, Math.floor(Date.now() / 1000) + 3600]);

                // 3. Check for Invitations OR Create Default Family
                const inviteRes = await client.query(
                    "SELECT * FROM invitations WHERE (email = $1) AND status = 'pending' ORDER BY created_at DESC LIMIT 1",
                    [email]
                );

                if (inviteRes.rows.length > 0) {
                    // Join Invited Family
                    const invite = inviteRes.rows[0];
                    await client.query(
                        "INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'member')",
                        [invite.family_id, user.id]
                    );
                    await client.query(
                        "UPDATE users SET default_family_id = $1 WHERE id = $2",
                        [invite.family_id, user.id]
                    );
                    await client.query(
                        "UPDATE invitations SET status = 'accepted', email = $2 WHERE id = $1",
                        [invite.id, email]
                    );
                } else {
                    // Create Default Family
                    const firstName = name ? name.split(' ')[0] : 'My';
                    const familyName = `${firstName}'s Family`;
                    const famRes = await client.query("INSERT INTO families (name) VALUES ($1) RETURNING id", [familyName]);
                    const familyId = famRes.rows[0].id;

                    await client.query("INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')", [familyId, user.id]);

                    await client.query(
                        "UPDATE users SET default_family_id = $1 WHERE id = $2",
                        [familyId, user.id]
                    );

                    // Default Cash Account
                    await client.query(`
                    INSERT INTO financial_accounts (name, type, current_balance, family_id, user_id, sort_order)
                    VALUES ('Cash', 'cash', 0, $1, $2, 0)
                `, [familyId, user.id]);
                }

                await client.query("COMMIT");
            } catch (e) {
                await client.query("ROLLBACK");
                throw e;
            } finally {
                client.release();
            }
        }

        return NextResponse.json({ success: true, user });

    } catch (error: any) {
        console.error("Verify API Error:", error);
        return NextResponse.json({ error: error.message || "Internal Server Error" }, { status: 500 });
    }
}

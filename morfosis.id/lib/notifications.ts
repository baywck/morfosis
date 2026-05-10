import admin from 'firebase-admin';
import { db } from '@/lib/db';

// Ensure firebase-admin is initialized (imported from firebase-admin.ts)
import '@/lib/firebase-admin';

interface TransactionNotificationData {
    type: 'income' | 'expense' | 'transfer';
    amount: number;
    description?: string;
    userName: string;
}

/**
 * Send push notifications to family members when a transaction is created.
 * Only sends to members who have notifications_enabled = true.
 * Excludes the user who created the transaction.
 */
export async function sendTransactionNotification(
    familyId: string,
    excludeUserId: string,
    data: TransactionNotificationData
) {
    try {
        // 1. Get all family members with notifications enabled (excluding the creator)
        const membersRes = await db.query(`
            SELECT u.id, u.name, u.notifications_enabled
            FROM users u
            JOIN family_members fm ON u.id = fm.user_id
            WHERE fm.family_id = $1
              AND u.id != $2
              AND u.notifications_enabled = true
        `, [familyId, excludeUserId]);

        if (membersRes.rows.length === 0) {
            console.log('No family members with notifications enabled to notify.');
            return;
        }

        const memberIds = membersRes.rows.map((m: any) => m.id);

        // 2. Get all push tokens for these members
        const tokensRes = await db.query(`
            SELECT pt.token, pt.id as token_id
            FROM push_tokens pt
            WHERE pt.user_id = ANY($1)
        `, [memberIds]);

        if (tokensRes.rows.length === 0) {
            console.log('No push tokens found for notifiable family members.');
            return;
        }

        const tokens = tokensRes.rows.map((t: any) => t.token);

        // 3. Build notification payload
        const typeLabels: Record<string, string> = {
            income: 'income',
            expense: 'expense',
            transfer: 'transfer',
        };

        const formattedAmount = new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            minimumFractionDigits: 0,
        }).format(data.amount);

        const title = `${data.userName} added a new ${typeLabels[data.type]}`;
        const body = data.description
            ? `${data.description} — ${formattedAmount}`
            : formattedAmount;

        // 4. Send multicast message
        const message: admin.messaging.MulticastMessage = {
            tokens,
            notification: {
                title,
                body,
            },
            data: {
                type: 'transaction',
                transactionType: data.type,
                amount: String(data.amount),
            },
            android: {
                priority: 'high',
                notification: {
                    priority: 'high',
                },
            },
        };

        const response = await admin.messaging().sendEachForMulticast(message);

        console.log(
            `Notifications sent: ${response.successCount} success, ${response.failureCount} failures`
        );

        // 5. Clean up invalid tokens
        if (response.failureCount > 0) {
            const invalidTokens: string[] = [];
            response.responses.forEach((resp, idx) => {
                if (!resp.success) {
                    const errorCode = resp.error?.code;
                    if (
                        errorCode === 'messaging/invalid-registration-token' ||
                        errorCode === 'messaging/registration-token-not-registered'
                    ) {
                        invalidTokens.push(tokens[idx]);
                    }
                }
            });

            if (invalidTokens.length > 0) {
                await db.query(
                    `DELETE FROM push_tokens WHERE token = ANY($1)`,
                    [invalidTokens]
                );
                console.log(`Cleaned up ${invalidTokens.length} invalid token(s).`);
            }
        }
    } catch (error) {
        console.error('Error sending transaction notification:', error);
    }
}

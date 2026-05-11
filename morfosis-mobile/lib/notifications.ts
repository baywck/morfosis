
import {
    getMessaging,
    getToken,
    deleteToken,
    onMessage,
    onTokenRefresh,
    requestPermission,
    AuthorizationStatus,
    setBackgroundMessageHandler
} from '@react-native-firebase/messaging';
import * as Notifications from 'expo-notifications';
import { API_URL } from '../constants/config';
import { getAuthHeader } from './auth';
import { Alert, Platform, Linking } from 'react-native';
import { router } from 'expo-router';

// 0. Background Handler (Must be called early)
export function setupBackgroundHandler() {
    // 1. Set background handler
    const messaging = getMessaging();
    messaging.setBackgroundMessageHandler(async remoteMessage => {
        console.log('Message handled in the background!', remoteMessage);
        // Note: functionality here is limited, but the system should display the notification
        // if the payload contains a 'notification' block and a valid channel.
    });
}

// 0b. Create Default Channel (Android)
export async function createDefaultChannel() {
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('general_notifications', {
            name: 'General Notifications',
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 250, 250, 250],
            lightColor: '#FF231F7C',
        });
        console.log('Notification channel created: general_notifications');
    }
}

// 1. Request Permission
// 1. Request Permission
export async function requestUserPermission() {
    try {
        // 1. Check existing status
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        // 2. If not granted, request permission
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        // 3. If still not granted, show alert
        if (finalStatus !== 'granted') {
            Alert.alert(
                'Notifications Disabled',
                'To receive updates about new family transactions, please enable notifications in your device settings.',
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Open Settings', onPress: () => Linking.openSettings() }
                ]
            );
            return false;
        }

        return true;
    } catch (error) {
        console.error('Error requesting permission:', error);
        return false;
    }
}

// 2. Register Token with Backend
export async function registerPushToken() {
    try {
        const hasPermission = await requestUserPermission();
        if (!hasPermission) return;

        // Ensure channel exists
        await createDefaultChannel();

        // Get the token
        const messaging = getMessaging();
        const token = await getToken(messaging);

        // Send to backend
        const headers = await getAuthHeader();
        await fetch(`${API_URL}/mobile/push-tokens`, {
            method: 'POST',
            headers: {
                ...headers,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                token,
                device_info: `${Platform.OS} ${Platform.Version}`
            })
        });

        console.log('Push token registered:', token);
    } catch (error) {
        console.error('Failed to register push token:', error);
    }
}

// 3. Unregister Token (Logout)
export async function unregisterPushToken() {
    try {
        const messaging = getMessaging();
        const token = await getToken(messaging);
        const headers = await getAuthHeader();
        await fetch(`${API_URL}/mobile/push-tokens?token=${token}`, {
            method: 'DELETE',
            headers
        });
        await deleteToken(messaging);
    } catch (error) {
        console.error('Failed to unregister push token:', error);
    }
}

// 4. Update Notification Preference
export async function updateNotificationPreference(enabled: boolean) {
    try {
        const headers = await getAuthHeader();
        await fetch(`${API_URL}/mobile/users/me/preferences`, {
            method: 'PUT',
            headers: {
                ...headers,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ notifications_enabled: enabled })
        });
    } catch (error) {
        console.error('Failed to update notification preference:', error);
    }
}

// 5. Setup Foreground Handler
export function setupForegroundHandler(showToast: (message: string, type?: 'success' | 'error' | 'warning' | 'info') => void) {
    const messaging = getMessaging();
    return onMessage(messaging, async remoteMessage => {
        console.log('A new FCM message arrived!', remoteMessage);

        const { notification } = remoteMessage;

        if (notification) {
            showToast(
                `${notification.title || 'Notification'}: ${notification.body}`,
                'info'
            );
        }
    });
}

// 6. Setup Token Refresh Listener
export function setupTokenRefreshListener() {
    const messaging = getMessaging();
    return onTokenRefresh(messaging, async token => {
        try {
            const headers = await getAuthHeader();
            await fetch(`${API_URL}/mobile/push-tokens`, {
                method: 'POST',
                headers: {
                    ...headers,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    token,
                    device_info: `${Platform.OS} ${Platform.Version}`
                })
            });
            console.log('Token refreshed and synced');
        } catch (error) {
            console.error('Failed to sync refreshed token:', error);
        }
    });
}

// 7. Setup Notification Response Listener (Deep Linking)
export function setupNotificationResponseListener() {
    return Notifications.addNotificationResponseReceivedListener(response => {
        const data = response.notification.request.content.data;
        console.log('Notification tapped:', data);

        if (data?.type === 'transaction') {
            // Navigate to transactions screen
            // We might need a small delay to ensure navigation is ready if app was killed
            setTimeout(() => {
                router.push('/(dashboard)/transactions');
            }, 500);
        }
    });
}

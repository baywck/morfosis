import "react-native-gesture-handler";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "../global.css";
import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { ThemeProvider, useTheme } from "../context/theme-context";
import { LanguageProvider } from "../context/language-context";
import { View, AppState } from "react-native";
import { ToastProvider, useToast } from "../components/ui/toast";
import { registerPushToken, setupForegroundHandler, setupTokenRefreshListener, setupBackgroundHandler, setupNotificationResponseListener } from "../lib/notifications";
import { useEffect } from "react";

// Set background handler
setupBackgroundHandler();

function AppContent() {
  const { isDark } = useTheme();
  const { show } = useToast();

  useEffect(() => {
    // Register token on mount (if logged in)
    registerPushToken();

    // Setup handlers
    const unsubscribeForeground = setupForegroundHandler((msg, type) => show(msg, type));
    const unsubscribeRefresh = setupTokenRefreshListener();
    const unsubscribeResponse = setupNotificationResponseListener();

    // Re-check permission on app resume
    const subscription = AppState.addEventListener('change', nextAppState => {
      if (nextAppState === 'active') {
        registerPushToken();
      }
    });

    return () => {
      unsubscribeForeground();
      unsubscribeRefresh();
      unsubscribeResponse.remove();
      subscription.remove();
    };
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: isDark ? '#111827' : '#ffffff' }} className={isDark ? 'dark' : ''}>
      <StatusBar style={isDark ? "light" : "dark"} backgroundColor={isDark ? "#111827" : "#ffffff"} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(dashboard)" />
      </Stack>
    </View>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <LanguageProvider>
            <ToastProvider>
              <AppContent />
            </ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

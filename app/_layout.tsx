import { useEffect, useRef } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import NetworkWatcher from "../src/components/NetworkWatcher";
import UpdateModal from "../src/components/UpdateModal";
import AppUpdateRequired from "../src/components/AppUpdateRequired";
import AppLockGate from "../src/components/AppLockGate";
import AlerteWebHote from "../src/components/AlerteWeb";
import EcranErreur from "../src/components/EcranErreur";
import { initDB } from "../src/services/db";
import {
  setupNotifications,
  speakAlert,
  triggerAlertVibration,
  addNotificationReceivedListener,
  addNotificationResponseReceivedListener,
} from "../src/services/notifications";

// Filet de sécurité expo-router : une exception pendant l'affichage d'un écran
// montre un écran « Réessayer » au lieu d'une page blanche.
export { EcranErreur as ErrorBoundary };

// Empêcher le splash natif de se cacher automatiquement
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const fgRef  = useRef<{ remove: () => void } | null>(null);
  const tapRef = useRef<{ remove: () => void } | null>(null);

  useEffect(() => {
    async function prepare() {
      try {
        // ── Base de données ─────────────────────────────────────
        try {
          initDB();
          console.log("[DB] Base SQLite initialisée");
        } catch (e) {
          console.error("[DB] Erreur d'initialisation SQLite :", e);
        }

        // ── Canal Android + permission notifications ────────────
        const granted = await setupNotifications();
        console.log("[Notif] Prêt :", granted ? "oui" : "permission refusée");
      } finally {
        // Cacher le splash natif — le LoadingScreen JS prend le relais
        await SplashScreen.hideAsync();
      }
    }

    prepare();

    // ── Listener foreground : TTS + vibration quand notif arrive app ouverte ──
    fgRef.current = addNotificationReceivedListener(notification => {
      const data = notification.request.content.data as Record<string, unknown>;
      if (data?.alertType && typeof data.alertType === "string") {
        triggerAlertVibration(data.alertType);
      }
      if (data?.speechMsg && typeof data.speechMsg === "string") {
        setTimeout(() => speakAlert(data.speechMsg as string), 800);
      }
    });

    // ── Listener tap : TTS quand l'user tape la notif (background) ──
    tapRef.current = addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      if (data?.speechMsg && typeof data.speechMsg === "string") {
        setTimeout(() => speakAlert(data.speechMsg as string), 600);
      }
    });

    return () => {
      fgRef.current?.remove();
      tapRef.current?.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      {/* Icônes sombres sur fond clair. Android est toujours « edge-to-edge »
          (SDK 54+) : la marge sous la barre d'état vient des safe areas. */}
      <StatusBar style="dark" />
      <NetworkWatcher />
      <UpdateModal />
      <AppUpdateRequired />
      <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="welcome" />
        <Stack.Screen
          name="onboarding"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="user-type"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="login"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="forgot-password"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen name="change-password" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="(supervisor-tabs)" />
        <Stack.Screen name="(inspecteur-tabs)" />
        <Stack.Screen
          name="today-summary"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="next-planning"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="sync-center"
          options={{ animation: "slide_from_right" }}
        />
        <Stack.Screen
          name="remarques"
          options={{ animation: "slide_from_bottom" }}
        />
        <Stack.Screen name="aide" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="aide-inspecteur" options={{ animation: "slide_from_right" }} />
        <Stack.Screen name="sup-suivi" options={{ animation: "slide_from_right" }} />
      </Stack>
      <AppLockGate />
      <AlerteWebHote />
    </SafeAreaProvider>
  );
}

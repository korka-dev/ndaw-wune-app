/**
 * Écran affiché quand un écran plante pendant son affichage.
 *
 * Sans lui, une exception de rendu laisse une page blanche (web) ou ferme
 * l'application (Android) — l'utilisateur ne sait pas quoi faire. Ici, il
 * peut réessayer ou revenir à l'accueil ; l'erreur est journalisée.
 */
import React, { useEffect } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { router } from "expo-router";
import { C } from "../utils/theme";
import { rf, rs } from "../utils/responsive";

export default function EcranErreur({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  useEffect(() => {
    console.error("[Écran] Erreur d'affichage :", error);
  }, [error]);

  return (
    <View style={st.root} accessibilityRole="alert">
      <Text style={st.titre}>Un problème est survenu</Text>
      <Text style={st.texte}>
        Cet écran n'a pas pu s'afficher. Vos saisies enregistrées sur le téléphone sont conservées.
      </Text>
      <TouchableOpacity style={st.btn} onPress={() => { retry().catch(() => {}); }}>
        <Text style={st.btnTxt}>Réessayer</Text>
      </TouchableOpacity>
      <TouchableOpacity style={st.lien} onPress={() => router.replace("/")}>
        <Text style={st.lienTxt}>Revenir à l'accueil</Text>
      </TouchableOpacity>
    </View>
  );
}

const st = StyleSheet.create({
  root:    { flex: 1, backgroundColor: C.bg, alignItems: "center", justifyContent: "center", padding: rs(28), gap: rs(12) },
  titre:   { fontSize: rf(20), fontWeight: "800", color: C.text, textAlign: "center" },
  texte:   { fontSize: rf(15), color: C.textMuted, textAlign: "center", lineHeight: rf(22) },
  btn:     { backgroundColor: C.primary, borderRadius: rs(14), paddingVertical: rs(14), paddingHorizontal: rs(32), marginTop: rs(8) },
  btnTxt:  { color: "#fff", fontWeight: "700", fontSize: rf(16) },
  lien:    { paddingVertical: rs(10) },
  lienTxt: { color: C.primary, fontWeight: "600", fontSize: rf(15) },
});

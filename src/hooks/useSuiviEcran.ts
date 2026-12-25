/**
 * Enregistre chaque visite d'un écran et le temps passé dessus.
 *
 * Une visite commence quand l'écran s'affiche et finit quand on passe à un autre
 * écran. Le temps où l'app est en arrière-plan ou le téléphone verrouillé n'est
 * pas compté ; après une absence de plus de REPRISE_MAX_MS, une nouvelle visite
 * commence (l'utilisateur a rouvert l'application).
 */
import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { flushUsage, mesurerEcran, ouvrirEcran, type VisiteEcran } from "../services/usage";

export const REPRISE_MAX_MS = 60_000;

interface EnCours { visite: VisiteEcran; cumul: number; debut: number | null; pause: number }

export function useSuiviEcran(feature: string, actif = true): void {
  const affiche = useRef(false);
  const enCours = useRef<EnCours | null>(null);

  const demarrer = useCallback(() => {
    if (!affiche.current) return;
    const v = enCours.current;
    if (v?.debut != null) return;
    const now = Date.now();
    if (v && now - v.pause < REPRISE_MAX_MS) {
      v.debut = now;
      return;
    }
    enCours.current = { visite: ouvrirEcran(feature), cumul: 0, debut: now, pause: 0 };
  }, [feature]);

  const suspendre = useCallback((): Promise<void> => {
    const v = enCours.current;
    if (v?.debut == null) return Promise.resolve();
    const now = Date.now();
    v.cumul += Math.max(0, now - v.debut);
    v.debut = null;
    v.pause = now;
    return mesurerEcran(v.visite, v.cumul / 1000);
  }, []);

  useFocusEffect(useCallback(() => {
    if (!actif) return;
    affiche.current = true;
    if (AppState.currentState !== "background") demarrer();
    return () => {
      affiche.current = false;
      suspendre().catch(() => {});
      enCours.current = null;
    };
  }, [actif, demarrer, suspendre]));

  useEffect(() => {
    const sub = AppState.addEventListener("change", (etat) => {
      if (etat === "active") demarrer();
      else if (etat === "background" && affiche.current) suspendre().then(flushUsage).catch(() => {});
    });
    return () => sub.remove();
  }, [demarrer, suspendre]);
}

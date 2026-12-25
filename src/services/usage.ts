/**
 * Traçage de l'utilisation des écrans (best-effort).
 *
 * Chaque visite d'écran donne un événement : envoyé dès l'ouverture, puis
 * renvoyé avec le même identifiant et la durée quand l'écran est quitté (le
 * serveur complète la ligne, sans doublon). Les événements passent par une file
 * AsyncStorage : hors ligne, ils partent à une ouverture d'écran suivante.
 * Les écrans utilisent le hook useSuiviEcran, qui mesure la durée.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { useStore } from "../store/useStore";
import { usageApi, type UsageEvent } from "./api";

const USAGE_QUEUE_KEY = "ared_usage_queue";
const MAX_QUEUE = 200;

/** `compte` reste sur le téléphone : un événement ne part que pour son auteur. */
type EnFile = UsageEvent & { compte?: string };

export interface VisiteEcran { id: string; feature: string; at: string; compte?: string }

let flushing = false;
let verrou: Promise<unknown> = Promise.resolve();

async function readQueue(): Promise<EnFile[]> {
  try {
    const raw = await AsyncStorage.getItem(USAGE_QUEUE_KEY);
    const file = raw ? JSON.parse(raw) : [];
    return Array.isArray(file) ? file : [];
  } catch {
    return [];
  }
}

/** Modifie la file, une opération à la fois : deux écrans ne s'écrasent pas. */
function modifierFile(fn: (file: EnFile[]) => EnFile[]): Promise<void> {
  const op = verrou.then(async () => {
    try {
      await AsyncStorage.setItem(USAGE_QUEUE_KEY, JSON.stringify(fn(await readQueue()).slice(-MAX_QUEUE)));
    } catch {
      /* silencieux */
    }
  });
  verrou = op;
  return op;
}

const compteActuel = (): string | undefined => useStore.getState().user?.id;

/** Enregistre l'ouverture d'un écran et tente d'envoyer la file. */
export function ouvrirEcran(feature: string): VisiteEcran {
  const visite: VisiteEcran = {
    id: Crypto.randomUUID(), feature, at: new Date().toISOString(), compte: compteActuel(),
  };
  modifierFile((file) => [...file, visite]).then(flushUsage).catch(() => {});
  return visite;
}

/** Met en file la durée d'une visite ; elle part avec le prochain envoi. */
export function mesurerEcran(visite: VisiteEcran, secondes: number): Promise<void> {
  const evt: EnFile = { ...visite, duration_seconds: Math.max(0, Math.round(secondes)) };
  return modifierFile((file) => [...file.filter((e) => e.id !== visite.id), evt]);
}

/** Envoie la file d'événements au serveur (best-effort). */
export async function flushUsage(): Promise<void> {
  if (flushing) return;
  flushing = true;
  try {
    await verrou;
    const compte = compteActuel();
    const aEnvoyer = (await readQueue()).filter((e) => !e.compte || e.compte === compte);
    if (!compte || !aEnvoyer.length) return;
    await usageApi.record(aEnvoyer.map(({ compte: _, ...evt }) => evt));
    // Ne retirer que ce qui est parti : un événement ajouté ou complété pendant
    // l'envoi reste en file.
    const partis = new Set(aEnvoyer.map((e) => JSON.stringify(e)));
    await modifierFile((file) => file.filter((e) => !partis.has(JSON.stringify(e))));
  } catch {
    // Hors-ligne ou erreur serveur → on garde la file pour plus tard
  } finally {
    flushing = false;
  }
}

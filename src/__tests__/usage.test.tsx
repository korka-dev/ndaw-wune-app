/** Logs d'utilisation : une visite = un événement, avec le temps passé sur l'écran. */
import React from "react";
import { AppState } from "react-native";
import { act, create } from "react-test-renderer";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "expo-router";

let mockN = 0;
let mockCompte: string | undefined = "u1";
jest.mock("expo-crypto", () => ({ randomUUID: () => `v${++mockN}` }));
jest.mock("../services/api", () => ({ usageApi: { record: jest.fn() } }));
jest.mock("../store/useStore", () => ({
  useStore: { getState: () => ({ user: mockCompte ? { id: mockCompte } : null }) },
}));

import { usageApi } from "../services/api";
import { flushUsage, mesurerEcran, ouvrirEcran } from "../services/usage";
import { REPRISE_MAX_MS, useSuiviEcran } from "../hooks/useSuiviEcran";

const record = usageApi.record as jest.Mock;
const CLE = "ared_usage_queue";
const attendre = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const file = async () => JSON.parse((await AsyncStorage.getItem(CLE)) ?? "[]");
const envoyes = () => record.mock.calls.flatMap(([evts]) => evts);

beforeEach(async () => {
  mockN = 0;
  mockCompte = "u1";
  record.mockReset().mockResolvedValue({});
  await AsyncStorage.removeItem(CLE);
});

describe("file d'événements", () => {
  test("ouverture envoyée, puis durée avec le même identifiant ; compte non transmis", async () => {
    const v = ouvrirEcran("accueil");
    await attendre();
    await mesurerEcran(v, 12.4);
    await flushUsage();
    expect(envoyes()).toEqual([
      { id: "v1", feature: "accueil", at: v.at },
      { id: "v1", feature: "accueil", at: v.at, duration_seconds: 12 },
    ]);
    expect(await file()).toEqual([]);
  });

  test("hors ligne : rien n'est perdu, la visite part en une seule fois", async () => {
    record.mockRejectedValue(new Error("réseau"));
    const v = ouvrirEcran("rapports");
    await attendre();
    await mesurerEcran(v, 30);
    expect(await file()).toHaveLength(1);
    record.mockReset().mockResolvedValue({});
    await flushUsage();
    expect(envoyes()).toEqual([{ id: "v1", feature: "rapports", at: v.at, duration_seconds: 30 }]);
  });

  test("un événement ajouté pendant l'envoi reste en file", async () => {
    let finir: (v?: unknown) => void = () => {};
    record.mockImplementationOnce(() => new Promise((r) => { finir = r; }));
    ouvrirEcran("accueil");
    await attendre();
    ouvrirEcran("rapports");
    await attendre();
    finir();
    await attendre();
    expect((await file()).map((e: { feature: string }) => e.feature)).toEqual(["rapports"]);
  });

  test("téléphone partagé : les événements d'un compte ne partent pas sous un autre", async () => {
    record.mockRejectedValue(new Error("réseau"));
    ouvrirEcran("accueil");
    await attendre();
    record.mockReset().mockResolvedValue({});
    mockCompte = "u2";
    await flushUsage();
    expect(record).not.toHaveBeenCalled();
    mockCompte = "u1";
    await flushUsage();
    expect(envoyes()).toHaveLength(1);
  });
});

describe("useSuiviEcran", () => {
  let quitter: (() => void) | undefined;
  let etatApp: (e: string) => void = () => {};
  let maintenant = 1_800_000_000_000;

  const Ecran = ({ actif = true }: { actif?: boolean }) => { useSuiviEcran("accueil", actif); return null; };
  const afficher = () => {
    const effet = (useFocusEffect as jest.Mock).mock.calls.at(-1)[0];
    quitter = effet();
  };

  beforeEach(() => {
    (useFocusEffect as jest.Mock).mockClear();
    jest.spyOn(Date, "now").mockImplementation(() => maintenant);
    jest.spyOn(AppState, "addEventListener").mockImplementation(((_: string, cb: (e: string) => void) => {
      etatApp = cb;
      return { remove: jest.fn() };
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  const durees = () => envoyes().filter((e) => e.duration_seconds != null).map((e) => [e.id, e.duration_seconds]);

  test("arrière-plan non compté ; brève absence = même visite, longue = nouvelle visite", async () => {
    act(() => { create(<Ecran />); });
    afficher();
    await attendre();
    maintenant += 20_000;
    etatApp("background");
    await attendre();
    expect(durees()).toEqual([["v1", 20]]);

    maintenant += REPRISE_MAX_MS - 1;   // brève absence
    etatApp("active");
    maintenant += 10_000;
    etatApp("background");
    await attendre();
    expect(durees()).toEqual([["v1", 20], ["v1", 30]]);

    maintenant += REPRISE_MAX_MS;       // longue absence
    etatApp("active");
    await attendre();
    maintenant += 5_000;
    quitter?.();
    await attendre();
    await flushUsage();
    expect(durees().at(-1)).toEqual(["v2", 5]);
  });

  test("écran quitté : le retour dans l'app ne rouvre pas de visite ; inactif : rien", async () => {
    act(() => { create(<Ecran />); });
    afficher();
    quitter?.();
    etatApp("active");
    await attendre();
    expect(new Set(envoyes().map((e) => e.id))).toEqual(new Set(["v1"]));

    act(() => { create(<Ecran actif={false} />); });
    afficher();
    await attendre();
    expect(mockN).toBe(1);
  });
});

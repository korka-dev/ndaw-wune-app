/**
 * Écran « Nouveau mot de passe » (premier login).
 *
 * Régression : sur Android, l'écran restait blanc après la saisie des
 * identifiants. Cause : KeyboardAvoidingView « height » figeait la hauteur
 * mesurée clavier ouvert. On vérifie ici que l'écran se rend avec son
 * contenu, que le clavier est fermé à l'ouverture et que le comportement
 * « height » n'est plus utilisé.
 */
import React from "react";
import { create, act } from "react-test-renderer";
import { KeyboardAvoidingView, Keyboard, Text } from "react-native";

jest.mock("expo-secure-store");
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), back: jest.fn() }) }));
jest.mock("../services/api", () => ({ api: { post: jest.fn() } }));
jest.mock("../store/useStore", () => ({ useStore: { setState: jest.fn() } }));
jest.mock("../services/cache", () => ({ clearCache: jest.fn() }));
jest.mock("../services/secureStorage", () => ({ clearAuthTokens: jest.fn(), deleteSecure: jest.fn() }));
jest.mock("../components/AredLogo", () => () => null);
jest.mock("../components/BackButton", () => () => null);

import ChangePasswordScreen from "../screens/ChangePasswordScreen";

function textes(root: ReturnType<typeof create>): string[] {
  return root.root.findAllByType(Text).map((t) => String(t.props.children ?? ""));
}

describe("ChangePasswordScreen", () => {
  test("se rend avec son contenu (pas de page vide)", () => {
    let root!: ReturnType<typeof create>;
    act(() => { root = create(<ChangePasswordScreen />); });
    const t = textes(root);
    expect(t).toContain("Nouveau mot de passe");
    expect(t).toContain("Confirmer le mot de passe");
    expect(t).toContain("Enregistrer et se reconnecter");
  });

  test("ferme le clavier à l'ouverture", () => {
    const spy = jest.spyOn(Keyboard, "dismiss");
    act(() => { create(<ChangePasswordScreen />); });
    expect(spy).toHaveBeenCalled();
  });

  test("n'utilise pas KeyboardAvoidingView « height » (écrase le contenu sur Android)", () => {
    let root!: ReturnType<typeof create>;
    act(() => { root = create(<ChangePasswordScreen />); });
    const kav = root.root.findByType(KeyboardAvoidingView);
    expect(kav.props.behavior).toBe("padding");
  });
});

describe("ChangePasswordScreen — règle des 8 caractères", () => {
  test("le bouton reste désactivé sous 8 caractères, actif à partir de 8", () => {
    const { TextInput, TouchableOpacity } = require("react-native");
    let root!: ReturnType<typeof create>;
    act(() => { root = create(<ChangePasswordScreen />); });
    const [nouveau, confirmation] = root.root.findAllByType(TextInput);
    const bouton = () => root.root.findAllByType(TouchableOpacity).find(
      (t: any) => t.findAllByType(Text).some((x: any) => x.props.children === "Enregistrer et se reconnecter"),
    );

    act(() => { nouveau.props.onChangeText("abc12"); confirmation.props.onChangeText("abc12"); });
    expect(bouton()!.props.disabled).toBe(true);

    act(() => { nouveau.props.onChangeText("abcd1234"); confirmation.props.onChangeText("abcd1234"); });
    expect(bouton()!.props.disabled).toBe(false);
  });
});

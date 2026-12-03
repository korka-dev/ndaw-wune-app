import { messageErreurApi } from "../utils/erreurApi";

const err = (detail: unknown) => ({ response: { status: 422, data: { detail } } });

describe("messageErreurApi", () => {
  test("détail texte", () => {
    expect(messageErreurApi(err("Compte désactivé."), "x")).toBe("Compte désactivé.");
  });
  test("erreur de validation FastAPI (liste) → messages lisibles, jamais un objet", () => {
    const m = messageErreurApi(err([{ loc: ["body", "new_password"], msg: "Value error, Le mot de passe doit contenir au moins 8 caractères.", type: "value_error" }]), "x");
    expect(m).toBe("Le mot de passe doit contenir au moins 8 caractères.");
  });
  test("objet {code, message}", () => {
    expect(messageErreurApi(err({ code: "X", message: "Séance déjà active." }), "x")).toBe("Séance déjà active.");
  });
  test("pas de réponse → repli", () => {
    expect(messageErreurApi(new Error("Network Error"), "Réessayez.")).toBe("Réessayez.");
  });
});

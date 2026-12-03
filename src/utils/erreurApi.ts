/**
 * Message lisible pour une erreur renvoyée par l'API.
 *
 * Le champ `detail` d'une réponse FastAPI n'est pas toujours une chaîne : une
 * erreur de validation (422) renvoie une LISTE d'objets {loc, msg, type}, et
 * certaines routes renvoient un objet {code, message}. Passer autre chose
 * qu'une chaîne à Alert.alert fait planter l'écran sur Android : toujours
 * passer par cette fonction avant d'afficher un détail serveur.
 */
export function messageErreurApi(err: unknown, repli: string): string {
  const detail = (err as { response?: { data?: { detail?: unknown } } } | null)?.response?.data?.detail;
  if (typeof detail === "string" && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((d) => (d && typeof d === "object" && typeof (d as { msg?: unknown }).msg === "string")
        ? (d as { msg: string }).msg.replace(/^Value error,\s*/i, "")
        : null)
      .filter((m): m is string => !!m);
    if (msgs.length) return msgs.join("\n");
  }
  if (detail && typeof detail === "object" && typeof (detail as { message?: unknown }).message === "string") {
    return (detail as { message: string }).message;
  }
  return repli;
}

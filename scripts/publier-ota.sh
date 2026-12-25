#!/usr/bin/env bash
# ==============================================================================
#  NDAW WUNE Mobile — Publier une mise à jour à chaud Android, avec contrôle
#
#  Ne pas lancer `eas update --environment …` directement : avec cette option,
#  l'outil ignore .env.production (EXPO_NO_DOTENV) et l'environnement EAS est
#  vide. Le bundle appelle alors http://10.0.2.2 au lieu de l'API (arrivé le
#  28/11 et le 25/12/2026).
#
#  Ici, le bundle est construit d'abord, son adresse d'API est lue dans le
#  fichier produit, et c'est CE fichier qui est envoyé. Le script relit ensuite
#  ce que le serveur de mises à jour distribue réellement.
#
#  Usage :  npm run publier:ota -- "message"
#           npm run publier:ota -- "message" --essai   # tout sauf l'envoi
# ==============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."

MESSAGE="${1:-}"
[ -n "$MESSAGE" ] || { echo "Usage : npm run publier:ota -- \"message\" [--essai]" >&2; exit 1; }
CANAL="preview"

git diff --quiet HEAD || { echo "❌ Modifications non commitées : commitez avant de publier." >&2; exit 1; }
bash scripts/verifier-bundle.sh
ATTENDUE="$(grep -E '^EXPO_PUBLIC_API_URL=' .env.production | tail -n1 | cut -d= -f2-)"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Échoue si le bundle appelle une autre adresse, ou n'en contient aucune.
controler() { # <fichier> <libellé>
  local trouvees
  trouvees="$(grep -aoE 'https?://[a-zA-Z0-9._:-]+/api/v1' "$1" | sort -u || true)"
  if [ "$trouvees" != "$ATTENDUE" ]; then
    echo "❌ $2 : adresse(s) trouvée(s) « $(echo "$trouvees" | tr '\n' ' ')», attendue « $ATTENDUE »." >&2
    return 1
  fi
  echo "✅ $2 : $ATTENDUE"
}

echo "▶ Construction du bundle Android…"
EXPO_PUBLIC_API_URL="$ATTENDUE" npx expo export --platform android --clear --source-maps --output-dir "$TMP/dist" > "$TMP/export.log" 2>&1 \
  || { tail -20 "$TMP/export.log" >&2; exit 1; }
BUNDLE="$TMP/dist/$(node -e 'console.log(require(process.argv[1]).fileMetadata.android.bundle)' "$TMP/dist/metadata.json")"
controler "$BUNDLE" "Bundle construit"

if [ "${2:-}" = "--essai" ]; then
  echo "Essai terminé : rien n'a été publié."
  exit 0
fi

echo "▶ Publication…"
npx eas-cli@latest update --branch "$CANAL" --platform android --environment preview \
  --skip-bundler --input-dir "$TMP/dist" --message "$MESSAGE" --non-interactive

echo "▶ Relecture de la version distribuée…"
VERSION="$(node -p 'require("./app.json").expo.version')"
URL="$(node -p 'require("./app.json").expo.updates.url')"
curl -fsS -m 30 "$URL" -H "expo-platform: android" -H "expo-runtime-version: $VERSION" \
  -H "expo-channel-name: $CANAL" -H "expo-protocol-version: 1" -H "accept: multipart/mixed" -o "$TMP/manifeste"
node -e '
const fs = require("fs"), [src, dst] = process.argv.slice(1);
const t = fs.readFileSync(src, "utf8");
const objet = (nom) => {
  const i = t.indexOf(`"${nom}":{`); if (i < 0) return {};
  let j = t.indexOf("{", i), n = 0, k = j;
  do { if (t[k] === "{") n++; else if (t[k] === "}") n--; k++; } while (n && k < t.length);
  return JSON.parse(t.slice(j, k));
};
const b = objet("launchAsset"), h = objet("assetRequestHeaders")[b.key] ?? {};
fs.writeFileSync(dst, [`url = "${b.url}"`, ...Object.entries(h).map(([c, v]) => `header = "${c}: ${String(v).replace(/"/g, "\\\"")}"`)].join("\n") + "\n");
' "$TMP/manifeste" "$TMP/curl.cfg"
curl -fsS -m 60 --compressed -K "$TMP/curl.cfg" -o "$TMP/servi"
controler "$TMP/servi" "Version $VERSION distribuée" \
  || { echo "   Republiez immédiatement une version correcte." >&2; exit 1; }

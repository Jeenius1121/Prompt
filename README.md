# Prompt Parfait ✨

Application Android qui écrit des prompts détaillés pour les générateurs d’images IA (ChatGPT, Midjourney, Gemini, Stable Diffusion, Flux, Leonardo, Ideogram, Grok, Copilot…) à partir d’une image, d’une description, ou des deux.

- **Version réelle par défaut** : un personnage dessiné (manga, jeu, dessin animé) est décrit comme une vraie photo : peau, matières, lumière, objectif.
- **Personnages sous licence** : le prompt les décrit par leur apparence, sans nom, franchise, studio ni logo, pour ne pas déclencher les filtres de copyright des générateurs.
- **Description courte sans image** : l’app propose quelques questions facultatives (tu peux passer).
- **Adapté à chaque générateur** : prompt principal, prompt négatif ou paramètres (`--ar`, `--style raw`…), version courte, traduction française et conseils.
- **Ajustements en une phrase** (« de nuit sous la pluie », « plus réaliste »…), historique et favoris.
- **Mises à jour intégrées** : les nouvelles versions s’installent dans l’application, sans réinstaller l’APK.

## Installer l’application

1. Sur ton téléphone Android, ouvre la dernière version : <https://github.com/Jeenius1121/Prompt/releases/latest>
2. Télécharge **`PromptParfait-x.y.z.apk`**, puis ouvre le fichier.
3. Android demande d’autoriser l’installation depuis ton navigateur (« applications inconnues ») : autorise-la, puis installe.

### Ajouter une clé IA (une seule fois)

L’application utilise **ta** clé ; elle reste sur ton téléphone et n’est envoyée qu’à l’IA choisie.

| IA | Prix | Où obtenir la clé |
| --- | --- | --- |
| **Google Gemini** (recommandé pour commencer) | gratuit (avec limites) | <https://aistudio.google.com/apikey> → « Create API key » |
| **Claude** (Anthropic) | payant, à l’usage | <https://platform.claude.com/settings/keys> |
| **OpenAI / OpenRouter / Mistral / Groq** | selon le service | site du service |

Dans l’app : **Réglages** → choisis l’IA → colle la clé → **Tester la clé et charger les modèles**.

## Mises à jour

- Au démarrage (et via **Réglages → Mises à jour**), l’app vérifie s’il existe une nouvelle version, la télécharge et l’installe toute seule. Elle s’applique au prochain lancement, ou tout de suite avec **Redémarrer**.
- Chaque paquet est vérifié (empreinte SHA-256). Si une nouvelle version ne démarre pas, l’app revient automatiquement à la précédente.
- Rarement, une version touche la partie Android de l’app. L’app te le signale alors et ouvre le téléchargement du nouvel APK, à installer par-dessus.

## Personnages sous licence

Le mode anti-copyright (Auto, Toujours ou Désactivé, dans « Plus d’options ») décrit un personnage existant uniquement par ses traits visuels. C’est fait pour un usage personnel (fan art). Pour un usage commercial, respecte les droits des ayants droit. L’app ne nomme jamais une personne réelle.

---

## Développement

Stack : React 19 + Vite + TypeScript, emballé pour Android avec Capacitor 9. Mises à jour à chaud avec `@capgo/capacitor-updater` (mode manuel, sans service tiers : les paquets sont servis par les releases GitHub).

```bash
npm ci
npm run dev        # app web sur http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run typecheck
npm run build && npm run e2e   # parcours complet dans Chromium, IA simulées (Playwright)
```

Le CLI Capacitor demande **Node 24** (`npx cap sync android`) ; l’APK se compile avec JDK 21 et le SDK Android (`cd android && ./gradlew assembleRelease`).

| Dossier | Rôle |
| --- | --- |
| `src/lib/promptEngine.ts` | consignes de l’IA (réalisme, anti-copyright…), messages, lecture des réponses |
| `src/lib/generators.ts`, `styles.ts` | règles propres à chaque générateur et à chaque style |
| `src/lib/ai/` | Claude (SDK officiel), Gemini, services compatibles OpenAI |
| `src/lib/updater.ts` | vérification, téléchargement et installation des mises à jour |
| `scripts/make-bundle.mjs` | crée `bundle-<version>.zip` et `latest.json` |
| `.github/workflows/release.yml` | compile, teste et publie chaque nouvelle version |

### Publier une version

1. Augmente `version` dans `package.json` (ex. `1.0.0` → `1.1.0`) et ajoute une section `## 1.1.0` dans `CHANGELOG.md` : elle s’affiche dans l’app après la mise à jour.
2. Si la partie Android a changé (plugin Capacitor ajouté ou mis à jour, config Android…), mets aussi `nativeMinVersion` à cette version : les anciennes installations seront invitées à installer le nouvel APK.
3. Pousse sur GitHub. Le workflow **Build & release** compile l’APK et crée la release `v1.1.0` avec l’APK, le paquet web et `latest.json`. Les téléphones se mettent à jour d’eux-mêmes.

### Clé de signature permanente (recommandé)

Android n’installe un APK par-dessus un autre que s’ils sont signés avec la même clé. Sans configuration, chaque APK est signé avec une clé temporaire. Ce n’est pas gênant tant que tout passe par les mises à jour intégrées, mais pour installer un nouvel APK il faudrait d’abord désinstaller l’ancien, ce qui efface les réglages et l’historique.

Pour une clé permanente, crée un keystore une fois et enregistre-le dans les secrets du dépôt (**Settings → Secrets and variables → Actions**) :

```bash
keytool -genkeypair -keystore prompt-parfait.p12 -storetype PKCS12 -alias prompt-parfait \
  -keyalg RSA -keysize 3072 -validity 36500 -dname "CN=Prompt Parfait"
base64 -w0 prompt-parfait.p12   # contenu du secret ANDROID_KEYSTORE_BASE64
```

- `ANDROID_KEYSTORE_BASE64` : la sortie de `base64`
- `ANDROID_KEYSTORE_PASSWORD` : le mot de passe choisi

Garde le fichier `.p12` et son mot de passe en lieu sûr, et ne les ajoute jamais au dépôt.

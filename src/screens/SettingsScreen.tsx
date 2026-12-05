import { useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Chips, Section, Toggle } from '../components/ui';
import { PROVIDERS, OPENAI_PRESETS, listModels, type ProviderId, type Effort } from '../lib/ai';
import { GENERATORS, ASPECT_RATIOS, type AspectRatio, type GeneratorId } from '../lib/generators';
import { STYLES } from '../lib/styles';
import { providerConfig } from '../lib/generate';
import type { Settings } from '../lib/storage';
import type { CopyrightMode, PromptLanguage } from '../lib/promptEngine';
import { APP_VERSION } from '../version';

export function SettingsScreen({
  settings,
  onChange,
  onOpenUrl,
  updatePanel,
  nativeVersion,
  onClearHistory,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
  onOpenUrl: (url: string) => void;
  updatePanel: ReactNode;
  nativeVersion: string | null;
  onClearHistory: () => void;
}) {
  const provider = PROVIDERS[settings.provider];
  const [showKey, setShowKey] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [testState, setTestState] = useState<{ kind: 'idle' | 'loading' | 'ok' | 'error'; message?: string }>({ kind: 'idle' });

  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const setKey = (v: string) => set({ keys: { ...settings.keys, [settings.provider]: v } });
  const setModel = (v: string) => set({ models: { ...settings.models, [settings.provider]: v } });
  const setDefaults = (patch: Partial<Settings['defaults']>) => set({ defaults: { ...settings.defaults, ...patch } });

  const switchProvider = (id: ProviderId) => {
    setModels([]);
    setTestState({ kind: 'idle' });
    set({ provider: id });
  };

  const testAndLoad = async () => {
    setTestState({ kind: 'loading' });
    try {
      const ids = await listModels(providerConfig(settings));
      setModels(ids);
      setTestState({ kind: 'ok', message: `Clé valide ✓ — ${ids.length} modèles disponibles.` });
    } catch (e) {
      setTestState({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const modelChoices = [...new Set([settings.models[settings.provider], ...provider.suggestedModels, ...models])].filter(Boolean);

  return (
    <div className="screen settings">
      <header className="screen-header">
        <h1>Réglages</h1>
      </header>

      <Section title="Intelligence artificielle" hint="L’IA qui analyse tes images et rédige les prompts, avec ta propre clé.">
        <div className="provider-list" role="radiogroup" aria-label="Fournisseur IA">
          {(Object.keys(PROVIDERS) as ProviderId[]).map((id) => {
            const p = PROVIDERS[id];
            const active = settings.provider === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`provider-card ${active ? 'active' : ''}`}
                onClick={() => switchProvider(id)}
                data-testid={`provider-${id}`}
              >
                <span className="provider-top">
                  <strong>{p.name}</strong>
                  <span className={`pill ${id === 'gemini' ? 'green' : id === 'anthropic' ? 'violet' : ''}`}>{p.badge}</span>
                </span>
                <span className="hint small">{p.note}</span>
                {settings.keys[id]?.trim() ? (
                  <span className="key-ok">
                    <Icon name="check" size={14} /> Clé enregistrée
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="card key-card">
          <h3>
            <Icon name="key" size={18} /> Clé API {provider.name}
          </h3>
          <ol className="steps">
            {provider.keySteps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <button type="button" className="btn small" onClick={() => onOpenUrl(provider.keyUrl)}>
            <Icon name="external" size={16} /> Obtenir une clé
          </button>

          <label className="field">
            <span>Clé API</span>
            <span className="input-with-btn">
              <input
                className="input"
                type={showKey ? 'text' : 'password'}
                autoComplete="off"
                spellCheck={false}
                placeholder={provider.keyPlaceholder}
                value={settings.keys[settings.provider] ?? ''}
                onChange={(e) => setKey(e.target.value)}
                data-testid="api-key"
              />
              <button type="button" className="icon-btn" aria-label={showKey ? 'Masquer' : 'Afficher'} onClick={() => setShowKey(!showKey)}>
                <Icon name={showKey ? 'eyeOff' : 'eye'} size={18} />
              </button>
            </span>
          </label>

          {settings.provider === 'openai' ? (
            <label className="field">
              <span>Adresse du service (compatible OpenAI)</span>
              <Chips
                ariaLabel="Service"
                value={OPENAI_PRESETS.find((p) => p.url === settings.openaiBaseUrl)?.url ?? ''}
                onChange={(url) => set({ openaiBaseUrl: url })}
                options={OPENAI_PRESETS.map((p) => ({ value: p.url, label: p.label }))}
              />
              <input className="input" value={settings.openaiBaseUrl} onChange={(e) => set({ openaiBaseUrl: e.target.value })} spellCheck={false} />
            </label>
          ) : null}

          <label className="field">
            <span>Modèle</span>
            <select className="input" value={settings.models[settings.provider]} onChange={(e) => setModel(e.target.value)} data-testid="model-select">
              {modelChoices.map((m) => (
                <option key={m} value={m}>
                  {m}
                  {m === provider.defaultModel ? ' (recommandé)' : ''}
                </option>
              ))}
            </select>
            <input
              className="input"
              value={settings.models[settings.provider]}
              onChange={(e) => setModel(e.target.value)}
              spellCheck={false}
              aria-label="Nom du modèle"
            />
          </label>

          <button type="button" className="btn" onClick={testAndLoad} disabled={testState.kind === 'loading' || !settings.keys[settings.provider]?.trim()} data-testid="test-key">
            <Icon name="check" size={16} /> {testState.kind === 'loading' ? 'Vérification…' : 'Tester la clé et charger les modèles'}
          </button>
          {testState.kind === 'ok' ? <p className="status ok">{testState.message}</p> : null}
          {testState.kind === 'error' ? <p className="status error">{testState.message}</p> : null}

          {settings.provider === 'anthropic' ? (
            <div className="field">
              <span>Niveau de réflexion</span>
              <Chips<Effort>
                ariaLabel="Niveau de réflexion"
                value={settings.effort}
                onChange={(v) => set({ effort: v })}
                options={[
                  { value: 'low', label: 'Rapide' },
                  { value: 'medium', label: 'Équilibré' },
                  { value: 'high', label: 'Approfondi' },
                ]}
              />
            </div>
          ) : null}
          <p className="hint small">
            <Icon name="shield" size={14} /> Ta clé reste sur ce téléphone et n’est envoyée qu’à {provider.name}.
          </p>
        </div>
      </Section>

      <Section title="Choix par défaut">
        <label className="field">
          <span>Générateur</span>
          <select className="input" value={settings.defaults.generator} onChange={(e) => setDefaults({ generator: e.target.value as GeneratorId })}>
            {GENERATORS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Style</span>
          <select className="input" value={settings.defaults.style} onChange={(e) => setDefaults({ style: e.target.value })}>
            {STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.emoji} {s.label}
              </option>
            ))}
          </select>
        </label>
        <div className="field">
          <span>Format</span>
          <Chips<AspectRatio> ariaLabel="Format par défaut" value={settings.defaults.ratio} onChange={(v) => setDefaults({ ratio: v })} options={ASPECT_RATIOS.map((r) => ({ value: r, label: r }))} />
        </div>
        <div className="field">
          <span>Anti-copyright</span>
          <Chips<CopyrightMode>
            ariaLabel="Anti-copyright par défaut"
            value={settings.defaults.copyrightMode}
            onChange={(v) => setDefaults({ copyrightMode: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'always', label: 'Toujours' },
              { value: 'off', label: 'Désactivé' },
            ]}
          />
        </div>
        <div className="field">
          <span>Langue du prompt</span>
          <Chips<PromptLanguage>
            ariaLabel="Langue par défaut"
            value={settings.defaults.language}
            onChange={(v) => setDefaults({ language: v })}
            options={[
              { value: 'en', label: 'Anglais' },
              { value: 'fr', label: 'Français' },
            ]}
          />
        </div>
        <Toggle
          checked={settings.askQuestions}
          onChange={(v) => set({ askQuestions: v })}
          label="Questions si description courte"
          hint="Sans image et avec peu de mots, l’app propose des questions facultatives."
        />
      </Section>

      <Section title="Mises à jour">
        {updatePanel}
        <Toggle
          checked={settings.autoUpdate}
          onChange={(v) => set({ autoUpdate: v })}
          label="Vérifier automatiquement"
          hint="Au démarrage, télécharge et installe les nouveautés en arrière-plan."
        />
        <p className="hint small">
          Version de l’app : {APP_VERSION}
          {nativeVersion ? ` · APK installé : ${nativeVersion}` : ''}
        </p>
      </Section>

      <Section title="Données">
        <button type="button" className="btn ghost" onClick={onClearHistory}>
          <Icon name="trash" size={16} /> Effacer l’historique (hors favoris)
        </button>
      </Section>

      <Section title="À propos">
        <p className="hint">
          Prompt Parfait analyse tes images et descriptions avec l’IA choisie pour écrire le meilleur prompt possible. Tes images, clés et
          historique restent sur ton téléphone ; ils ne sont envoyés qu’au fournisseur IA sélectionné.
        </p>
        <p className="hint">
          Le mode anti-copyright décrit un personnage par son apparence, sans nom ni logo, pour un usage personnel (fan art). Pour un usage
          commercial, respecte les droits des ayants droit.
        </p>
      </Section>
    </div>
  );
}

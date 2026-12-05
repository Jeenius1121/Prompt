import { useRef, useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Banner, Chips, Collapsible, Section } from '../components/ui';
import { GENERATORS, ASPECT_RATIOS, ASPECT_LABELS, getGenerator, type AspectRatio, type GeneratorId } from '../lib/generators';
import { STYLES, FRAMINGS } from '../lib/styles';
import { MAX_IMAGES, type PickedImage } from '../lib/images';
import { countWords, type CopyrightMode, type PromptLanguage } from '../lib/promptEngine';

export interface CreateForm {
  description: string;
  generator: GeneratorId;
  style: string;
  ratio: AspectRatio;
  framing: string;
  copyrightMode: CopyrightMode;
  language: PromptLanguage;
}

function RatioIcon({ ratio }: { ratio: string }) {
  const [w, h] = ratio.split(':').map(Number);
  const scale = 16 / Math.max(w, h);
  return <span className="ratio-icon" style={{ width: Math.round(w * scale), height: Math.round(h * scale) }} />;
}

export function CreateScreen({
  form,
  onChange,
  images,
  onAddFiles,
  onRemoveImage,
  onSubmit,
  hasKey,
  askQuestions,
  onOpenSettings,
  topBanner,
}: {
  form: CreateForm;
  onChange: (patch: Partial<CreateForm>) => void;
  images: PickedImage[];
  onAddFiles: (files: File[]) => void;
  onRemoveImage: (id: string) => void;
  onSubmit: () => void;
  hasKey: boolean;
  askQuestions: boolean;
  onOpenSettings: () => void;
  topBanner?: ReactNode;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const generator = getGenerator(form.generator);
  const words = countWords(form.description);
  const canSubmit = images.length > 0 || words > 0;

  const pick = () => fileInput.current?.click();

  return (
    <div className="screen create">
      <header className="app-header">
        <div className="brand">
          <span className="logo">
            <Icon name="sparkles" size={22} />
          </span>
          <div>
            <h1>Prompt Parfait</h1>
            <p>Le prompt idéal pour tes images IA</p>
          </div>
        </div>
      </header>

      {topBanner}

      {!hasKey ? (
        <Banner
          tone="accent"
          icon="key"
          action={
            <button type="button" className="btn small" onClick={onOpenSettings}>
              Configurer
            </button>
          }
        >
          <strong>Bienvenue !</strong> Ajoute d’abord une clé IA (gratuite avec Google Gemini) pour générer tes prompts.
        </Banner>
      ) : null}

      <Section title="Image de référence" hint="Optionnel — jusqu’à 4 images (personnage, tenue, décor…).">
        <div
          className={`image-grid ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            onAddFiles(Array.from(e.dataTransfer.files));
          }}
        >
          {images.map((img, i) => (
            <div className="image-tile" key={img.id}>
              <img src={img.dataUrl} alt={`Référence ${i + 1}`} />
              {i === 0 && images.length > 1 ? <span className="tile-badge">Principale</span> : null}
              <button type="button" className="tile-remove" aria-label="Retirer l’image" onClick={() => onRemoveImage(img.id)}>
                <Icon name="x" size={16} />
              </button>
            </div>
          ))}
          {images.length < MAX_IMAGES ? (
            <button type="button" className="image-add" onClick={pick} data-testid="add-image">
              <Icon name={images.length ? 'plus' : 'camera'} size={26} />
              <span>{images.length ? 'Ajouter' : 'Ajouter une image'}</span>
            </button>
          ) : null}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          data-testid="file-input"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length) onAddFiles(files);
          }}
        />
      </Section>

      <Section title="Description" hint={images.length ? 'Ce que tu veux changer ou ajouter (tenue, décor, pose, ambiance…).' : 'Décris le personnage ou la scène. Même court, ça marche !'}>
        <textarea
          className="textarea"
          rows={4}
          value={form.description}
          placeholder={
            images.length
              ? 'Ex : en version réelle, debout sous la pluie dans une rue de Tokyo la nuit, regard déterminé…'
              : 'Ex : une guerrière elfe aux cheveux argentés dans une forêt enneigée…'
          }
          onChange={(e) => onChange({ description: e.target.value })}
          data-testid="description"
        />
        {!images.length && words > 0 && words < 20 && askQuestions ? (
          <p className="hint small accent-text">
            <Icon name="info" size={14} /> Description courte : je te proposerai quelques questions (facultatives) pour l’enrichir.
          </p>
        ) : null}
      </Section>

      <Section title="Générateur d’images" hint={generator.hint}>
        <Chips
          ariaLabel="Générateur"
          wrap={false}
          value={form.generator}
          onChange={(v) => onChange({ generator: v })}
          options={GENERATORS.map((g) => ({ value: g.id, label: g.name }))}
        />
      </Section>

      <Section title="Style">
        <div className="style-grid" role="radiogroup" aria-label="Style">
          {STYLES.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={form.style === s.id}
              className={`style-card ${form.style === s.id ? 'active' : ''}`}
              onClick={() => onChange({ style: s.id })}
            >
              <span className="style-emoji">{s.emoji}</span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Format">
        <Chips
          ariaLabel="Format"
          value={form.ratio}
          onChange={(v) => onChange({ ratio: v })}
          options={ASPECT_RATIOS.map((r) => ({
            value: r,
            label: (
              <span className="ratio-chip">
                <RatioIcon ratio={r} />
                {r} <small>{ASPECT_LABELS[r]}</small>
              </span>
            ),
          }))}
        />
      </Section>

      <Collapsible title="Plus d’options (cadrage, copyright, langue)" icon="settings" testId="more-options">
        <div className="option-block">
          <h3>Cadrage</h3>
          <Chips ariaLabel="Cadrage" value={form.framing} onChange={(v) => onChange({ framing: v })} options={FRAMINGS.map((f) => ({ value: f.id, label: f.label }))} />
        </div>
        <div className="option-block">
          <h3>Personnage sous licence (anti-copyright)</h3>
          <Chips<CopyrightMode>
            ariaLabel="Mode anti-copyright"
            value={form.copyrightMode}
            onChange={(v) => onChange({ copyrightMode: v })}
            options={[
              { value: 'auto', label: 'Auto' },
              { value: 'always', label: 'Toujours' },
              { value: 'off', label: 'Désactivé' },
            ]}
          />
          <p className="hint small">
            {form.copyrightMode === 'auto'
              ? 'Si un personnage connu (manga, film, jeu…) est détecté, le prompt le décrit sans nom ni logo pour passer les filtres.'
              : form.copyrightMode === 'always'
                ? 'Le prompt ne contiendra jamais de nom de personnage, de franchise ou de marque.'
                : 'Les noms sont autorisés (utile pour Stable Diffusion en local, sans filtre).'}
          </p>
        </div>
        <div className="option-block">
          <h3>Langue du prompt</h3>
          <Chips<PromptLanguage>
            ariaLabel="Langue du prompt"
            value={form.language}
            onChange={(v) => onChange({ language: v })}
            options={[
              { value: 'en', label: 'Anglais (recommandé)' },
              { value: 'fr', label: 'Français' },
            ]}
          />
          <p className="hint small">La traduction française est toujours affichée sous le prompt.</p>
        </div>
      </Collapsible>

      <div className="sticky-cta">
        <button type="button" className="btn primary big" disabled={!canSubmit} onClick={onSubmit} data-testid="generate">
          <Icon name="sparkles" size={20} /> Créer le prompt parfait
        </button>
      </div>
    </div>
  );
}

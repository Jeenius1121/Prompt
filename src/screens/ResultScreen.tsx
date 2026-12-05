import { useState } from 'react';
import { Icon } from '../components/Icon';
import { Banner, Collapsible } from '../components/ui';
import { getGenerator } from '../lib/generators';
import { getStyle } from '../lib/styles';
import { fullPromptText } from '../lib/promptEngine';
import type { HistoryEntry } from '../lib/storage';

const REFINE_IDEAS = [
  'Encore plus réaliste',
  'Ambiance de nuit',
  'Plan plus large',
  'Plus de détails sur la tenue',
  'Fond plus simple',
  'Pose plus dynamique',
];

function CopyBlock({
  title,
  text,
  onCopy,
  mono = true,
  testId,
}: {
  title: string;
  text: string;
  onCopy: (text: string, label: string) => void;
  mono?: boolean;
  testId?: string;
}) {
  return (
    <div className="copy-block" data-testid={testId}>
      <div className="copy-head">
        <h3>{title}</h3>
        <button type="button" className="btn tiny" onClick={() => onCopy(text, title)}>
          <Icon name="copy" size={15} /> Copier
        </button>
      </div>
      <p className={mono ? 'prompt-text' : ''}>{text}</p>
    </div>
  );
}

export function ResultScreen({
  entry,
  onCopy,
  onShare,
  onOpenGenerator,
  onRefine,
  onToggleFavorite,
  onNew,
  onBack,
}: {
  entry: HistoryEntry;
  onCopy: (text: string, label: string) => void;
  onShare: (text: string) => void;
  onOpenGenerator: (text: string, url: string) => void;
  onRefine: (instruction: string) => void;
  onToggleFavorite: () => void;
  onNew: () => void;
  onBack: () => void;
}) {
  const [instruction, setInstruction] = useState('');
  const { result, input } = entry;
  const gen = getGenerator(input.generator);
  const style = getStyle(input.style);
  const main = fullPromptText(result, input.generator);
  const showParams = Boolean(result.parameters);
  const a = result.analysis;

  return (
    <div className="screen result">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Retour" onClick={onBack}>
          <Icon name="back" />
        </button>
        <h1>Ton prompt</h1>
        <button
          type="button"
          className={`icon-btn ${entry.favorite ? 'fav' : ''}`}
          aria-label={entry.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          onClick={onToggleFavorite}
        >
          <Icon name="star" filled={entry.favorite} />
        </button>
      </header>

      <div className="tags">
        <span className="tag">{gen.name}</span>
        <span className="tag">
          {style.emoji} {style.label}
        </span>
        <span className="tag">{input.ratio}</span>
      </div>

      {a.is_licensed_character ? (
        <Banner tone="success" icon="shield">
          <strong>
            Personnage sous licence détecté
            {a.character_name ? ` : ${a.character_name}` : ''}
            {a.franchise ? ` (${a.franchise})` : ''}.
          </strong>{' '}
          {input.copyrightMode === 'off'
            ? 'Mode anti-copyright désactivé : les noms peuvent apparaître.'
            : 'Le prompt le décrit sans nom ni logo pour passer les filtres.'}
          {result.copyright_notes_fr ? <span className="banner-detail">{result.copyright_notes_fr}</span> : null}
        </Banner>
      ) : null}
      {a.is_real_person ? (
        <Banner tone="warning" icon="alert">
          Personne réelle détectée : le prompt décrit l’apparence générale sans identité (les générateurs bloquent les vraies personnes).
        </Banner>
      ) : null}

      <div className="card main-prompt" data-testid="main-prompt">
        <div className="copy-head">
          <h3>Prompt {gen.copyWithParameters && showParams ? '+ paramètres' : 'principal'}</h3>
          <span className="hint small">{main.length} caractères</span>
        </div>
        <p className="prompt-text big">{main}</p>
        <div className="actions">
          <button type="button" className="btn primary" onClick={() => onCopy(main, 'Prompt')} data-testid="copy-main">
            <Icon name="copy" size={18} /> Copier
          </button>
          <button type="button" className="btn" onClick={() => onShare(main)}>
            <Icon name="share" size={18} /> Partager
          </button>
          {gen.url ? (
            <button type="button" className="btn" onClick={() => onOpenGenerator(main, gen.url)}>
              <Icon name="external" size={18} /> Ouvrir
            </button>
          ) : null}
        </div>
      </div>

      {showParams && !gen.copyWithParameters ? (
        <CopyBlock title="Réglages conseillés" text={result.parameters} onCopy={onCopy} mono={false} testId="parameters" />
      ) : null}
      {result.negative_prompt ? (
        <CopyBlock title="Prompt négatif" text={result.negative_prompt} onCopy={onCopy} testId="negative" />
      ) : null}
      {result.short_prompt ? (
        <CopyBlock
          title="Version courte"
          text={gen.copyWithParameters && showParams ? `${result.short_prompt} ${result.parameters}` : result.short_prompt}
          onCopy={onCopy}
          testId="short"
        />
      ) : null}

      {result.prompt_fr ? (
        <Collapsible title="Traduction en français" icon="info" testId="translation">
          <p className="translation">{result.prompt_fr}</p>
        </Collapsible>
      ) : null}

      {result.tips_fr.length ? (
        <div className="card tips">
          <h3>
            <Icon name="wand" size={18} /> Conseils
          </h3>
          <ul>
            {result.tips_fr.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {a.subject_fr || a.key_traits_fr.length ? (
        <Collapsible title="Ce que l’IA a analysé" icon="eye">
          {entry.thumbs.length ? (
            <div className="thumbs">
              {entry.thumbs.map((t, i) => (
                <img key={i} src={t} alt="" />
              ))}
            </div>
          ) : null}
          {a.subject_fr ? <p>{a.subject_fr}</p> : null}
          {a.key_traits_fr.length ? (
            <ul className="traits">
              {a.key_traits_fr.map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          ) : null}
          {input.description ? (
            <p className="hint small">
              Ta description : « {input.description} »
            </p>
          ) : null}
        </Collapsible>
      ) : null}

      <div className="card refine">
        <h3>
          <Icon name="refresh" size={18} /> Ajuster le prompt
        </h3>
        <div className="chips wrap">
          {REFINE_IDEAS.map((idea) => (
            <button key={idea} type="button" className="chip" onClick={() => setInstruction(idea)}>
              {idea}
            </button>
          ))}
        </div>
        <div className="refine-row">
          <input
            className="input"
            value={instruction}
            placeholder="Ex : tenue rouge, sous la pluie…"
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && instruction.trim()) onRefine(instruction.trim());
            }}
            data-testid="refine-input"
          />
          <button
            type="button"
            className="btn primary"
            disabled={!instruction.trim()}
            onClick={() => onRefine(instruction.trim())}
            data-testid="refine"
          >
            Ajuster
          </button>
        </div>
      </div>

      <button type="button" className="btn ghost wide" onClick={onNew}>
        <Icon name="plus" size={18} /> Nouveau prompt
      </button>
      <p className="hint small center">
        Généré avec {entry.model} · {new Date(entry.createdAt).toLocaleString('fr-FR')}
      </p>
    </div>
  );
}

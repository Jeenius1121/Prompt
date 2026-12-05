import { useMemo, useState } from 'react';
import { Icon } from '../components/Icon';
import { Chips } from '../components/ui';
import { getGenerator } from '../lib/generators';
import type { HistoryEntry } from '../lib/storage';

export function HistoryScreen({
  history,
  onOpen,
  onDelete,
  onToggleFavorite,
  onClear,
}: {
  history: HistoryEntry[];
  onOpen: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
  onToggleFavorite: (entry: HistoryEntry) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'fav'>('all');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((e) => {
      if (filter === 'fav' && !e.favorite) return false;
      if (!q) return true;
      return [e.result.prompt, e.input.description, e.result.analysis.subject_fr, e.result.analysis.character_name]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [history, query, filter]);

  return (
    <div className="screen history">
      <header className="screen-header">
        <h1>Historique</h1>
        {history.length ? (
          <button type="button" className="btn tiny ghost" onClick={onClear}>
            <Icon name="trash" size={15} /> Vider
          </button>
        ) : null}
      </header>

      {history.length ? (
        <>
          <div className="search">
            <Icon name="search" size={18} />
            <input className="input" placeholder="Rechercher un prompt…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <Chips<'all' | 'fav'>
            ariaLabel="Filtre"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: `Tous (${history.length})` },
              { value: 'fav', label: `★ Favoris (${history.filter((e) => e.favorite).length})` },
            ]}
          />
        </>
      ) : null}

      {!history.length ? (
        <div className="empty">
          <Icon name="history" size={42} />
          <p>Tes prompts apparaîtront ici.</p>
        </div>
      ) : null}

      <ul className="history-list">
        {items.map((e) => (
          <li key={e.id} className="history-item" data-testid="history-item">
            <button type="button" className="history-open" onClick={() => onOpen(e)}>
              {e.thumbs[0] ? (
                <img src={e.thumbs[0]} alt="" className="history-thumb" />
              ) : (
                <span className="history-thumb placeholder">
                  <Icon name="sparkles" size={22} />
                </span>
              )}
              <span className="history-text">
                <span className="history-meta">
                  {getGenerator(e.input.generator).name} · {new Date(e.createdAt).toLocaleDateString('fr-FR')}
                </span>
                <span className="history-title">
                  {e.result.analysis.subject_fr || e.input.description || 'Prompt'}
                </span>
                <span className="history-excerpt">{e.result.prompt}</span>
              </span>
            </button>
            <div className="history-actions">
              <button
                type="button"
                className={`icon-btn small ${e.favorite ? 'fav' : ''}`}
                aria-label="Favori"
                onClick={() => onToggleFavorite(e)}
              >
                <Icon name="star" size={18} filled={e.favorite} />
              </button>
              <button type="button" className="icon-btn small" aria-label="Supprimer" onClick={() => onDelete(e.id)}>
                <Icon name="trash" size={18} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {history.length && !items.length ? <p className="hint center">Aucun résultat.</p> : null}
    </div>
  );
}

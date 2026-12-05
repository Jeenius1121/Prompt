import { Icon } from '../components/Icon';
import type { QuestionSet } from '../lib/promptEngine';

export interface AnswerState {
  selected: string[];
  other: string;
}

export function answersToText(state: AnswerState | undefined): string {
  if (!state) return '';
  return [...state.selected, state.other.trim()].filter(Boolean).join(', ');
}

export function QuestionsScreen({
  set,
  answers,
  onAnswer,
  onGenerate,
  onSkip,
  onBack,
}: {
  set: QuestionSet;
  answers: Record<string, AnswerState>;
  onAnswer: (id: string, state: AnswerState) => void;
  onGenerate: () => void;
  onSkip: () => void;
  onBack: () => void;
}) {
  const answeredCount = set.questions.filter((q) => answersToText(answers[q.id])).length;

  return (
    <div className="screen questions">
      <header className="screen-header">
        <button type="button" className="icon-btn" aria-label="Retour" onClick={onBack}>
          <Icon name="back" />
        </button>
        <h1>Quelques précisions</h1>
      </header>

      <p className="intro">{set.intro_fr || 'Ces questions sont facultatives : réponds à celles qui t’inspirent, ou passe directement.'}</p>

      {set.questions.map((q, idx) => {
        const state = answers[q.id] ?? { selected: [], other: '' };
        const toggle = (opt: string) => {
          const has = state.selected.includes(opt);
          const selected = q.multiple
            ? has
              ? state.selected.filter((s) => s !== opt)
              : [...state.selected, opt]
            : has
              ? []
              : [opt];
          onAnswer(q.id, { ...state, selected });
        };
        return (
          <div className="card question" key={q.id} data-testid="question">
            <div className="question-head">
              <span className="q-num">{idx + 1}</span>
              <h2>{q.question}</h2>
            </div>
            {q.multiple ? <p className="hint small">Plusieurs choix possibles</p> : null}
            <div className="chips wrap">
              {q.options.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  className={`chip ${state.selected.includes(opt) ? 'active' : ''}`}
                  aria-pressed={state.selected.includes(opt)}
                  onClick={() => toggle(opt)}
                >
                  {opt}
                </button>
              ))}
            </div>
            <input
              className="input"
              placeholder="Autre / précise…"
              value={state.other}
              onChange={(e) => onAnswer(q.id, { ...state, other: e.target.value })}
            />
          </div>
        );
      })}

      <div className="sticky-cta two">
        <button type="button" className="btn ghost" onClick={onSkip} data-testid="skip-questions">
          Passer
        </button>
        <button type="button" className="btn primary" onClick={onGenerate} data-testid="answer-questions">
          <Icon name="sparkles" size={18} /> Générer{answeredCount ? ` (${answeredCount})` : ''}
        </button>
      </div>
    </div>
  );
}

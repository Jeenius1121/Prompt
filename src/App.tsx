import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import type { BundleInfo } from '@capgo/capacitor-updater';
import { Icon } from './components/Icon';
import { Banner, Sheet } from './components/ui';
import { CreateScreen, type CreateForm } from './screens/CreateScreen';
import { QuestionsScreen, answersToText, type AnswerState } from './screens/QuestionsScreen';
import { ResultScreen } from './screens/ResultScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { AIError, type AIImage } from './lib/ai';
import { generatePrompt, generateQuestions, refinePrompt } from './lib/generate';
import { getGenerator } from './lib/generators';
import { MAX_IMAGES, processImageFile, type PickedImage } from './lib/images';
import { copyText, isNative, openExternal, shareText } from './lib/native';
import {
  FALLBACK_QUESTIONS,
  shouldAskQuestions,
  type GenerationInput,
  type QuestionSet,
} from './lib/promptEngine';
import {
  addHistory,
  clearHistory,
  deleteHistory,
  hasApiKey,
  loadHistory,
  loadSettings,
  newId,
  saveSettings,
  updateHistory,
  type HistoryEntry,
  type Settings,
} from './lib/storage';
import {
  applyBundleNow,
  applyPendingBundle,
  checkForUpdate,
  consumeJustUpdated,
  downloadBundle,
  getNativeVersion,
  markChecked,
  notifyReady,
  shouldAutoCheck,
  updatesSupported,
} from './lib/updater';
import { RELEASES_PAGE_URL } from './version';

type Screen = 'create' | 'questions' | 'result' | 'history' | 'settings';

interface Busy {
  labels: string[];
  controller: AbortController;
}

type UpdateUi =
  | { kind: 'idle' }
  | { kind: 'unsupported' }
  | { kind: 'checking' }
  | { kind: 'up-to-date' }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string; notes: string; bundle: BundleInfo }
  | { kind: 'native'; version: string; notes: string; apkUrl: string }
  | { kind: 'error'; message: string };

function generationLabels(hasImages: boolean, generatorName: string): string[] {
  return hasImages
    ? [
        'Analyse de l’image…',
        'Repérage des détails : visage, tenue, lumière…',
        'Vérification des droits (personnage sous licence ?)…',
        `Rédaction du prompt pour ${generatorName}…`,
        'Dernières finitions…',
      ]
    : [
        'Imagination de la scène…',
        'Vérification des droits (personnage sous licence ?)…',
        `Rédaction du prompt pour ${generatorName}…`,
        'Dernières finitions…',
      ];
}

function emptyForm(settings: Settings): CreateForm {
  return { description: '', ...settings.defaults };
}

export default function App() {
  const [settings, setSettingsState] = useState<Settings>(() => loadSettings());
  const [screen, setScreen] = useState<Screen>('create');
  const [form, setForm] = useState<CreateForm>(() => emptyForm(loadSettings()));
  const [images, setImages] = useState<PickedImage[]>([]);
  const [questionSet, setQuestionSet] = useState<QuestionSet | null>(null);
  const [answers, setAnswers] = useState<Record<string, AnswerState>>({});
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [current, setCurrent] = useState<HistoryEntry | null>(null);
  const [resultFrom, setResultFrom] = useState<Screen>('create');
  const [busy, setBusy] = useState<Busy | null>(null);
  const [labelIndex, setLabelIndex] = useState(0);
  const [error, setError] = useState<Error | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ message: string; action: () => void } | null>(null);
  const [update, setUpdate] = useState<UpdateUi>({ kind: updatesSupported() ? 'idle' : 'unsupported' });
  const [nativeVersion, setNativeVersion] = useState<string | null>(null);
  const [justUpdated, setJustUpdated] = useState<{ version: string; notes: string } | null>(null);

  const sessionImages = useRef(new Map<string, AIImage[]>());
  const toastTimer = useRef<number | undefined>(undefined);
  const stateRef = useRef({ screen, busy, error, confirm, resultFrom, justUpdated });
  stateRef.current = { screen, busy, error, confirm, resultFrom, justUpdated };

  const showToast = useCallback((message: string) => {
    window.clearTimeout(toastTimer.current);
    setToast(message);
    // Long enough to read: about 2.5 s for "Copié ✓", up to 6 s for a three-line error.
    toastTimer.current = window.setTimeout(() => setToast(null), Math.min(6000, 2000 + message.length * 40));
  }, []);

  const updateSettings = useCallback((s: Settings) => {
    setSettingsState(s);
    saveSettings(s);
  }, []);

  /* ---------------------------------------------------------------- startup & updates */

  const runUpdateCheck = useCallback(
    async (manual: boolean) => {
      if (!updatesSupported()) {
        setUpdate({ kind: 'unsupported' });
        return;
      }
      setUpdate({ kind: 'checking' });
      try {
        const res = await checkForUpdate(manual);
        markChecked();
        if (res.status === 'unsupported') {
          setUpdate({ kind: 'unsupported' });
        } else if (res.status === 'up-to-date') {
          setUpdate({ kind: 'up-to-date' });
          if (manual) showToast('Tu as déjà la dernière version ✓');
        } else if (res.status === 'native') {
          setUpdate({
            kind: 'native',
            version: res.latest.version,
            notes: res.latest.notes,
            apkUrl: res.latest.apkUrl || RELEASES_PAGE_URL,
          });
        } else {
          const { latest } = res;
          setUpdate({ kind: 'downloading', version: latest.version, percent: 0 });
          const bundle = await downloadBundle(latest, (percent) =>
            setUpdate((u) => (u.kind === 'downloading' ? { ...u, percent } : u)),
          );
          setUpdate({ kind: 'ready', version: latest.version, notes: latest.notes, bundle });
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        setUpdate({ kind: 'error', message });
        if (manual) showToast(`Mise à jour impossible : ${message}`);
      }
    },
    [showToast],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    void (async () => {
      // The app rendered: confirm this version works (otherwise the updater rolls back automatically).
      await notifyReady();
      // An update downloaded last time is installed now, before the user starts typing.
      if (await applyPendingBundle()) return;
      if (cancelled) return;
      void getNativeVersion().then(setNativeVersion);
      const updated = consumeJustUpdated();
      if (updated) setJustUpdated(updated);
      if (loadSettings().autoUpdate && updatesSupported() && shouldAutoCheck()) {
        timer = window.setTimeout(() => void runUpdateCheck(false), 2500);
      }
    })();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [runUpdateCheck]);

  // Keep the form in sync when defaults change in Settings.
  const defaultsKey = JSON.stringify(settings.defaults);
  const firstDefaults = useRef(true);
  useEffect(() => {
    if (firstDefaults.current) {
      firstDefaults.current = false;
      return;
    }
    setForm((f) => ({ ...f, ...settings.defaults }));
  }, [defaultsKey]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen, current?.id]);

  // Rotating progress labels while the AI works.
  useEffect(() => {
    if (!busy) return;
    setLabelIndex(0);
    const t = window.setInterval(() => setLabelIndex((i) => Math.min(i + 1, busy.labels.length - 1)), 3800);
    return () => window.clearInterval(t);
  }, [busy]);

  // Android back button.
  useEffect(() => {
    if (!isNative()) return;
    const handle = CapApp.addListener('backButton', () => {
      const st = stateRef.current;
      if (st.busy) return st.busy.controller.abort();
      if (st.error) return setError(null);
      if (st.confirm) return setConfirm(null);
      if (st.justUpdated) return setJustUpdated(null);
      if (st.screen === 'questions') return setScreen('create');
      if (st.screen === 'result') return setScreen(st.resultFrom === 'history' ? 'history' : 'create');
      if (st.screen !== 'create') return setScreen('create');
      void CapApp.minimizeApp();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, []);

  /* ---------------------------------------------------------------- generation */

  const runBusy = useCallback(
    async (labels: string[], task: (signal: AbortSignal) => Promise<void>) => {
      const controller = new AbortController();
      setBusy({ labels, controller });
      try {
        await task(controller.signal);
      } catch (e) {
        if (controller.signal.aborted || (e instanceof AIError && e.kind === 'aborted')) {
          showToast('Génération annulée');
        } else {
          setError(e instanceof Error ? e : new Error(String(e)));
        }
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  const buildInput = (answersList?: { question: string; answer: string }[]): GenerationInput => ({
    description: form.description,
    generator: form.generator,
    style: form.style,
    ratio: form.ratio,
    framing: form.framing,
    copyrightMode: form.copyrightMode,
    language: form.language,
    imageCount: images.length,
    answers: answersList,
  });

  const runGeneration = (input: GenerationInput) => {
    const picked = images;
    void runBusy(generationLabels(picked.length > 0, getGenerator(input.generator).name), async (signal) => {
      const aiImages = picked.map((i) => i.ai);
      const result = await generatePrompt(settings, input, aiImages, signal);
      const entry: HistoryEntry = {
        id: newId(),
        createdAt: Date.now(),
        input,
        thumbs: picked.map((i) => i.thumb),
        result,
        provider: settings.provider,
        model: settings.models[settings.provider],
      };
      sessionImages.current.set(entry.id, aiImages);
      setHistory(addHistory(entry));
      setCurrent(entry);
      setResultFrom('create');
      setScreen('result');
    });
  };

  const handleSubmit = () => {
    if (!hasApiKey(settings)) {
      showToast('Ajoute d’abord ta clé IA');
      setScreen('settings');
      return;
    }
    if (!form.description.trim() && !images.length) {
      showToast('Ajoute une image ou une description');
      return;
    }
    const input = buildInput();
    if (settings.askQuestions && shouldAskQuestions(form.description, images.length)) {
      void runBusy(['Je prépare quelques questions pour t’aider…'], async (signal) => {
        let set: QuestionSet;
        try {
          set = await generateQuestions(settings, input, signal);
        } catch (e) {
          // Unusable answer: generic questions instead. Key, quota or network problems: show the error.
          const recoverable = e instanceof AIError && ['invalid', 'truncated', 'refusal'].includes(e.kind);
          if (signal.aborted || !recoverable) throw e;
          set = FALLBACK_QUESTIONS;
        }
        setQuestionSet(set);
        setAnswers({});
        setScreen('questions');
      });
      return;
    }
    runGeneration(input);
  };

  const generateFromQuestions = (useAnswers: boolean) => {
    const list =
      useAnswers && questionSet
        ? questionSet.questions
            .map((q) => ({ question: q.question, answer: answersToText(answers[q.id]) }))
            .filter((a) => a.answer)
        : [];
    runGeneration(buildInput(list));
  };

  const handleRefine = (instruction: string) => {
    const entry = current;
    if (!entry) return;
    const aiImages = sessionImages.current.get(entry.id) ?? [];
    void runBusy(['Ajustement du prompt…', `Réécriture pour ${getGenerator(entry.input.generator).name}…`], async (signal) => {
      const result = await refinePrompt(settings, entry.input, aiImages, entry.result, instruction, signal);
      const description = [entry.input.description.trim(), `[Ajustement] ${instruction}`].filter(Boolean).join('\n');
      const next: HistoryEntry = {
        ...entry,
        id: newId(),
        createdAt: Date.now(),
        input: { ...entry.input, description },
        result,
        favorite: false,
        provider: settings.provider,
        model: settings.models[settings.provider],
      };
      sessionImages.current.set(next.id, aiImages);
      setHistory(addHistory(next));
      setCurrent(next);
      showToast('Prompt ajusté ✓');
    });
  };

  /* ---------------------------------------------------------------- actions */

  const addFiles = async (files: File[]) => {
    const room = MAX_IMAGES - images.length;
    if (room <= 0) return showToast(`${MAX_IMAGES} images maximum`);
    try {
      const processed = await Promise.all(files.slice(0, room).map(processImageFile));
      setImages((prev) => [...prev, ...processed].slice(0, MAX_IMAGES));
      if (files.length > room) showToast(`${MAX_IMAGES} images maximum`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Image illisible');
    }
  };

  const copy = async (text: string, label = 'Texte') => {
    try {
      await copyText(text);
      showToast(`${label} copié ✓`);
    } catch {
      showToast('Copie impossible');
    }
  };

  const share = async (text: string) => {
    const res = await shareText(text, 'Prompt');
    if (res === 'copied') showToast('Prompt copié ✓');
  };

  const openGenerator = async (text: string, url: string) => {
    await copy(text, 'Prompt');
    openExternal(url);
  };

  const toggleFavorite = (entry: HistoryEntry) => {
    const list = updateHistory(entry.id, { favorite: !entry.favorite });
    setHistory(list);
    if (current?.id === entry.id) setCurrent({ ...entry, favorite: !entry.favorite });
  };

  const newPrompt = () => {
    setForm((f) => ({ ...f, description: '' }));
    setImages([]);
    setQuestionSet(null);
    setScreen('create');
  };

  /* ---------------------------------------------------------------- update UI */

  const updateBanner =
    update.kind === 'ready' ? (
      <Banner
        tone="accent"
        icon="rocket"
        action={
          <button type="button" className="btn small" onClick={() => void applyBundleNow(update.bundle)}>
            Redémarrer
          </button>
        }
      >
        <strong>Version {update.version} prête !</strong> Redémarre pour en profiter (sinon elle s’installera au prochain lancement).
      </Banner>
    ) : update.kind === 'native' ? (
      <Banner
        tone="warning"
        icon="download"
        action={
          <button type="button" className="btn small" onClick={() => openExternal(update.apkUrl)}>
            Télécharger
          </button>
        }
      >
        <strong>Nouvelle version {update.version}</strong> : elle demande d’installer la nouvelle application (APK) par-dessus l’actuelle.
      </Banner>
    ) : null;

  const updatePanel = (
    <div className="card update-card" data-testid="update-panel">
      {update.kind === 'unsupported' ? (
        <p className="hint">Les mises à jour automatiques fonctionnent dans l’application Android.</p>
      ) : null}
      {update.kind === 'checking' ? <p className="status">Recherche de mise à jour…</p> : null}
      {update.kind === 'up-to-date' ? <p className="status ok">✓ Tu as la dernière version.</p> : null}
      {update.kind === 'error' ? <p className="status error">Erreur : {update.message}</p> : null}
      {update.kind === 'downloading' ? (
        <div>
          <p className="status">Téléchargement de la version {update.version}… {Math.round(update.percent)} %</p>
          <div className="progress">
            <span style={{ width: `${Math.max(4, Math.min(100, update.percent))}%` }} />
          </div>
        </div>
      ) : null}
      {update.kind === 'ready' ? (
        <div>
          <p className="status ok">Version {update.version} téléchargée ✓</p>
          {update.notes ? <pre className="notes">{update.notes}</pre> : null}
          <button type="button" className="btn primary" onClick={() => void applyBundleNow(update.bundle)}>
            <Icon name="rocket" size={18} /> Redémarrer et installer
          </button>
        </div>
      ) : null}
      {update.kind === 'native' ? (
        <div>
          <p className="status">Version {update.version} disponible : nouvelle application à installer.</p>
          {update.notes ? <pre className="notes">{update.notes}</pre> : null}
          <button type="button" className="btn primary" onClick={() => openExternal(update.apkUrl)}>
            <Icon name="download" size={18} /> Télécharger l’APK
          </button>
          <p className="hint small">Installe-la par-dessus l’actuelle : tes réglages et ton historique sont conservés.</p>
        </div>
      ) : null}
      {update.kind !== 'unsupported' && update.kind !== 'downloading' && update.kind !== 'checking' ? (
        <button type="button" className="btn" onClick={() => void runUpdateCheck(true)} data-testid="check-update">
          <Icon name="refresh" size={16} /> Rechercher une mise à jour
        </button>
      ) : null}
    </div>
  );

  /* ---------------------------------------------------------------- render */

  return (
    <div className="app">
      <main className="content">
        {screen === 'create' ? (
          <CreateScreen
            form={form}
            onChange={(patch) => setForm((f) => ({ ...f, ...patch }))}
            images={images}
            onAddFiles={(files) => void addFiles(files)}
            onRemoveImage={(id) => setImages((prev) => prev.filter((i) => i.id !== id))}
            onSubmit={handleSubmit}
            hasKey={hasApiKey(settings)}
            askQuestions={settings.askQuestions}
            onOpenSettings={() => setScreen('settings')}
            topBanner={updateBanner}
          />
        ) : null}
        {screen === 'questions' && questionSet ? (
          <QuestionsScreen
            set={questionSet}
            answers={answers}
            onAnswer={(id, state) => setAnswers((a) => ({ ...a, [id]: state }))}
            onGenerate={() => generateFromQuestions(true)}
            onSkip={() => generateFromQuestions(false)}
            onBack={() => setScreen('create')}
          />
        ) : null}
        {screen === 'result' && current ? (
          <ResultScreen
            entry={current}
            onCopy={(text, label) => void copy(text, label)}
            onShare={(text) => void share(text)}
            onOpenGenerator={(text, url) => void openGenerator(text, url)}
            onRefine={handleRefine}
            onToggleFavorite={() => toggleFavorite(current)}
            onNew={newPrompt}
            onBack={() => setScreen(resultFrom === 'history' ? 'history' : 'create')}
          />
        ) : null}
        {screen === 'history' ? (
          <HistoryScreen
            history={history}
            onOpen={(entry) => {
              setCurrent(entry);
              setResultFrom('history');
              setScreen('result');
            }}
            onDelete={(id) => {
              setHistory(deleteHistory(id));
              showToast('Supprimé');
            }}
            onToggleFavorite={toggleFavorite}
            onClear={() =>
              setConfirm({
                message: 'Effacer tout l’historique ? Les favoris sont conservés.',
                action: () => setHistory(clearHistory(true)),
              })
            }
          />
        ) : null}
        {screen === 'settings' ? (
          <SettingsScreen
            settings={settings}
            onChange={updateSettings}
            onOpenUrl={openExternal}
            updatePanel={updatePanel}
            nativeVersion={nativeVersion}
            onClearHistory={() =>
              setConfirm({
                message: 'Effacer l’historique ? Les favoris sont conservés.',
                action: () => setHistory(clearHistory(true)),
              })
            }
          />
        ) : null}
      </main>

      <nav className="tabbar" aria-label="Navigation">
        <button type="button" className={screen === 'create' || screen === 'questions' || (screen === 'result' && resultFrom !== 'history') ? 'active' : ''} onClick={() => setScreen('create')} data-testid="tab-create">
          <Icon name="sparkles" size={22} />
          <span>Créer</span>
        </button>
        <button type="button" className={screen === 'history' || (screen === 'result' && resultFrom === 'history') ? 'active' : ''} onClick={() => setScreen('history')} data-testid="tab-history">
          <Icon name="history" size={22} />
          <span>Historique</span>
        </button>
        <button type="button" className={screen === 'settings' ? 'active' : ''} onClick={() => setScreen('settings')} data-testid="tab-settings">
          <Icon name="settings" size={22} />
          {(update.kind === 'ready' || update.kind === 'native') && screen !== 'settings' ? <span className="dot" /> : null}
          <span>Réglages</span>
        </button>
      </nav>

      {busy ? (
        <div className="busy" role="alert" aria-busy="true" data-testid="busy">
          <div className="busy-card">
            <div className="orb" />
            <p className="busy-label">{busy.labels[labelIndex]}</p>
            <button type="button" className="btn ghost small" onClick={() => busy.controller.abort()}>
              Annuler
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <Sheet title="Oups…" onClose={() => setError(null)}>
          <p data-testid="error-message">{error.message}</p>
          {error instanceof AIError && error.detail ? <p className="hint small detail">{error.detail}</p> : null}
          <div className="sheet-actions">
            {error instanceof AIError && (error.kind === 'auth' || error.kind === 'model') ? (
              <button
                type="button"
                className="btn primary"
                onClick={() => {
                  setError(null);
                  setScreen('settings');
                }}
              >
                Ouvrir les réglages
              </button>
            ) : null}
            <button type="button" className="btn" onClick={() => setError(null)}>
              OK
            </button>
          </div>
        </Sheet>
      ) : null}

      {confirm ? (
        <Sheet title="Confirmer" onClose={() => setConfirm(null)}>
          <p>{confirm.message}</p>
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={() => setConfirm(null)}>
              Annuler
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                confirm.action();
                setConfirm(null);
                showToast('Historique effacé');
              }}
            >
              Effacer
            </button>
          </div>
        </Sheet>
      ) : null}

      {justUpdated ? (
        <Sheet title={`Mise à jour installée ✨`} onClose={() => setJustUpdated(null)}>
          <p>Prompt Parfait est passé en version {justUpdated.version}.</p>
          {justUpdated.notes ? <pre className="notes">{justUpdated.notes}</pre> : null}
          <div className="sheet-actions">
            <button type="button" className="btn primary" onClick={() => setJustUpdated(null)}>
              Super !
            </button>
          </div>
        </Sheet>
      ) : null}

      {toast ? (
        <div className="toast" role="status" data-testid="toast" onClick={() => setToast(null)}>
          {toast}
        </div>
      ) : null}
    </div>
  );
}

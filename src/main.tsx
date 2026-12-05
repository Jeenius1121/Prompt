import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { resetToBuiltin } from './lib/updater';
import { APP_VERSION } from './version';
import './styles.css';

/**
 * If a (live-updated) version crashes while rendering, App never confirms it to the updater,
 * which then rolls back to the previous working version automatically. This screen also lets the
 * user go back to the version shipped inside the APK right away (that crashed version is then no
 * longer installed automatically).
 */
class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Crash', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash">
        <h1>Oups, l’application a planté</h1>
        <p>{this.state.error.message}</p>
        <p className="hint">Version {APP_VERSION}</p>
        <button
          type="button"
          className="btn primary"
          onClick={() => {
            void resetToBuiltin().finally(() => window.location.reload());
          }}
        >
          Revenir à la version d’origine
        </button>
        <button type="button" className="btn" onClick={() => window.location.reload()}>
          Recharger
        </button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </StrictMode>,
);

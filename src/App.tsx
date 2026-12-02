import { Component, useEffect, type ReactNode } from 'react';
import { Setup } from './ui/Setup';
import { Lock } from './ui/Lock';
import { Shell } from './ui/Shell';
import { useApp, AppProvider } from './ui/state';
import { useHashRoute } from './ui/useRoute';

export function App() {
  return (
    <AppProvider>
      <ErrorBoundary>
        <Root />
      </ErrorBoundary>
    </AppProvider>
  );
}

function Root() {
  const app = useApp();
  const { route, go, replace } = useHashRoute();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  useEffect(() => {
    if (app.user && !window.location.hash) replace({ name: 'pos' });
  }, [app.user, replace]);

  if (!app.ready) return <div className="splash">Mi Tienda</div>;
  if (app.bootError) {
    return (
      <div className="screen">
        <h1>No pude abrir la tienda</h1>
        <p>{app.bootError}</p>
      </div>
    );
  }
  if (!app.store) return <Setup />;
  if (!app.user) return <Lock />;
  return <Shell route={route} go={go} />;
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null };

  static getDerivedStateFromError(error: Error) {
    return { error: error.message };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="screen">
          <h1>Algo salió mal</h1>
          <p>{this.state.error}</p>
          <button type="button" className="btn btn-primary btn-block" onClick={() => window.location.reload()}>
            Recargar
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

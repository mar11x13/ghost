import { GhostProvider, useGhost } from './hooks/useGhostStore';
import { AppShell } from './components/AppShell';
import { GhostLogo } from './components/GhostLogo';
import { SimulationBar } from './components/SimulationBar';
import { OverviewView } from './views/OverviewView';
import { MapView } from './views/MapView';
import { RoutesView } from './views/RoutesView';
import { SavedView } from './views/SavedView';
import { SettingsView } from './views/SettingsView';

function GhostWorkspace() {
  const { ready, activeTab } = useGhost();

  if (!ready) {
    return (
      <div className="flex h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[var(--bg)] text-[var(--ink)]">
        <GhostLogo size={28} />
        <div className="h-[2px] w-24 overflow-hidden rounded-full bg-[var(--border)]">
          <div className="h-full w-1/2 rounded-full bg-[var(--accent)] animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      {/* Keep views lightweight; unmount inactive map views so only 1 WebGL context runs at once */}
      <div className="relative h-full w-full overflow-hidden">
        {activeTab === 'overview' && <OverviewView />}
        {activeTab === 'map' && <MapView />}
        {activeTab === 'routes' && <RoutesView />}
        {activeTab === 'saved' && <SavedView />}
        {activeTab === 'settings' && <SettingsView />}

        {/* Compact floating live simulation control bar when on Saved or Settings */}
        {(activeTab === 'saved' || activeTab === 'settings') && (
          <div className="fixed left-3 right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+66px)] md:left-auto md:right-6 md:bottom-6 md:w-[340px] z-40">
            <SimulationBar />
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function App() {
  return (
    <GhostProvider>
      <GhostWorkspace />
    </GhostProvider>
  );
}

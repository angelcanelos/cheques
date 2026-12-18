import { useEffect, useState } from 'react'
import Sidebar, { ViewKey } from './components/Sidebar'
import WorkersView from './views/WorkersView'
import SettingsView from './views/SettingsView'
import SheetChecksView from './views/sheet/SheetChecksView'
import { CatalogMode, loadMode, saveMode } from './lib/mode'

export default function App(): JSX.Element {
  const [view, setView] = useState<ViewKey>('write')
  const [mode, setMode] = useState<CatalogMode>(loadMode)

  useEffect(() => {
    document.documentElement.dataset.mode = mode
  }, [mode])

  function handleModeChange(next: CatalogMode): void {
    setMode(next)
    saveMode(next)
  }

  return (
    <div className="fondo-app flex h-screen w-screen text-ink-900">
      <Sidebar active={view} onSelect={setView} mode={mode} onModeChange={handleModeChange} />
      <main className="flex-1 overflow-y-auto">
        {view === 'write' && <SheetChecksView key="inkjet" printer="inkjet" mode={mode} onModeChange={handleModeChange} />}
        {view === 'book' && <SheetChecksView key="book" printer="book" mode={mode} onModeChange={handleModeChange} />}
        {view === 'dots' && <SheetChecksView key="dotMatrix" printer="dotMatrix" mode={mode} onModeChange={handleModeChange} />}
        {view === 'workers' && <WorkersView mode={mode} />}
        {view === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}

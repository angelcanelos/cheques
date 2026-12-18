import { CatalogMode, modeTitle } from '../../lib/mode'
import ScaledPreview from '../../components/ScaledPreview'

/** Solo se muestra la parte de arriba de la hoja carta, donde está el cheque. */
export const PREVIEW_WIDTH_MM = 215.9
export const PREVIEW_HEIGHT_MM = 80

export function SheetPreview({ html, maxWidthPx }: { html: string | null; maxWidthPx: number }): JSX.Element {
  return (
    <ScaledPreview
      html={html}
      pageWidthMm={PREVIEW_WIDTH_MM}
      pageHeightMm={PREVIEW_HEIGHT_MM}
      maxWidthPx={maxWidthPx}
      maxHeightPx={1000}
    />
  )
}

/** Selector de qué catálogo usar (es el mismo que el de la barra lateral). */
export function CatalogToggle({
  mode,
  onChange
}: {
  mode: CatalogMode
  onChange: (mode: CatalogMode) => void
}): JSX.Element {
  return (
    <div className="inline-flex rounded-full bg-surface-muted p-1">
      {(['trabajadores', 'ejidatarios'] as CatalogMode[]).map((m) => (
        <button
          key={m}
          onClick={() => onChange(m)}
          className={`rounded-full px-5 py-2 text-[14px] font-semibold transition-all ${
            mode === m ? 'bg-brand-600 text-white shadow-boton' : 'text-ink-500 hover:text-ink-800'
          }`}
        >
          {modeTitle(m)}
        </button>
      ))}
    </div>
  )
}

export function todayIso(): string {
  const now = new Date()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${m}-${d}`
}

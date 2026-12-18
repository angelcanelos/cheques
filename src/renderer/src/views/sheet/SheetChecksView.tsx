import { useState } from 'react'
import { Tab, Tabs } from '@heroui/react'
import { BookOpen, FileText, Printer } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import { CatalogMode } from '../../lib/mode'
import type { SheetPrinterKind } from '@shared/types'
import SheetIssueTab from './SheetIssueTab'
import BookIssueTab from './BookIssueTab'
import SheetHistoryTab from './SheetHistoryTab'
import SheetCalibrationTab from './SheetCalibrationTab'

interface SheetChecksViewProps {
  /** 'inkjet' = "Emitir cheque" (la Epson, el principal); 'dotMatrix' = "Cheques puntos". */
  printer: SheetPrinterKind
  mode: CatalogMode
  onModeChange: (mode: CatalogMode) => void
}

type TabKey = 'issue' | 'history' | 'calibration'

const HEADERS = {
  inkjet: {
    icon: FileText,
    title: 'Emitir Cheque',
    subtitle: 'Cheques Banorte, uno por uno en la Epson de tinta (el cheque entra parado).'
  },
  book: {
    icon: BookOpen,
    title: 'Imprimir libro',
    subtitle: 'Hojas del libro Banorte: 3 cheques unidos, se imprimen juntos en la Epson.'
  },
  dotMatrix: {
    icon: Printer,
    title: 'Cheques puntos',
    subtitle: 'Cheques Banorte, uno por uno en la impresora de puntos.'
  }
} as const

/**
 * Cheques Banorte sueltos (los que antes se llenaban a mano). El mismo módulo sirve para la Epson
 * y para la de puntos; cada uno tiene su propia calibración.
 */
export default function SheetChecksView({ printer, mode, onModeChange }: SheetChecksViewProps): JSX.Element {
  const [tab, setTab] = useState<TabKey>('issue')
  const header = HEADERS[printer]

  return (
    <div className="mx-auto max-w-[1400px] px-10 py-9">
      <PageHeader icon={header.icon} title={header.title} subtitle={header.subtitle} />

      <Tabs
        aria-label={`Secciones de ${header.title}`}
        selectedKey={tab}
        onSelectionChange={(key) => setTab(key as TabKey)}
        radius="full"
        size="lg"
        color="primary"
        classNames={{ base: 'mb-7', tabList: 'bg-white shadow-card p-1.5', tab: 'h-11 px-6' }}
      >
        <Tab key="issue" title="Emitir e imprimir" />
        <Tab key="history" title="Historial" />
        <Tab key="calibration" title="Calibración" />
      </Tabs>

      {tab === 'issue' &&
        (printer === 'book' ? (
          <BookIssueTab mode={mode} onModeChange={onModeChange} />
        ) : (
          <SheetIssueTab printer={printer} mode={mode} onModeChange={onModeChange} />
        ))}
      {tab === 'history' && <SheetHistoryTab printer={printer} mode={mode} />}
      {tab === 'calibration' && <SheetCalibrationTab printer={printer} />}
    </div>
  )
}

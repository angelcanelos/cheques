import { useEffect, useRef, useState } from 'react'
import { Button, DatePicker, Input, addToast } from '@heroui/react'
import type { DatePickerProps } from '@heroui/react'
import { parseDate } from '@internationalized/date'
import { ArrowDown, ArrowUp, Printer } from 'lucide-react'
import SearchableCombo from '../../components/SearchableCombo'
import { useDialogs } from '../../components/Dialogs'
import { amountToPesosText } from '@shared/amountToWords'
import { toCents } from '../../lib/currency'
import { errorMessage } from '../../lib/errors'
import { CatalogMode, modeSingular, modeTitle } from '../../lib/mode'
import { SHEET_NUDGE_MM, nudgeSheet, sheetNudgeMm } from '@shared/sheetLayout'
import type { Ejidatario, SheetCalibration, SheetPrinterKind, Worker } from '@shared/types'
import { CatalogToggle, todayIso } from './common'

type Person = Worker | Ejidatario

// HeroUI trae su propia copia de @internationalized/date; los tipos son equivalentes.
const toDateValue = (iso: string): DatePickerProps['value'] =>
  parseDate(iso) as unknown as DatePickerProps['value']

const LABEL = 'mb-2 block text-[15px] font-semibold text-ink-700'
const inputWrapper =
  'h-14 rounded-2xl border-[1.5px] border-surface-border bg-white px-5 shadow-none data-[hover=true]:border-ink-200 group-data-[focus=true]:border-brand-500 group-data-[focus=true]:ring-4 group-data-[focus=true]:ring-brand-100'

interface SheetIssueTabProps {
  printer: SheetPrinterKind
  mode: CatalogMode
  onModeChange: (mode: CatalogMode) => void
}

export default function SheetIssueTab({ printer, mode, onModeChange }: SheetIssueTabProps): JSX.Element {
  const { alert } = useDialogs()
  const [people, setPeople] = useState<Person[]>([])
  const [personName, setPersonName] = useState('')
  const [amountText, setAmountText] = useState('')
  const [date, setDate] = useState(todayIso())
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<SheetCalibration | null>(null)
  const amountRef = useRef<HTMLInputElement>(null)
  const personRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.api.sheet.loadCalibration(printer).then(setSheet)
  }, [printer])

  useEffect(() => {
    const api = mode === 'ejidatarios' ? window.api.ejidatarios : window.api.workers
    api.listActive().then(setPeople)
  }, [mode])

  const amountValue = amountText.trim() === '' ? 0 : Number(amountText.replace(',', '.'))
  const amountValid = Number.isFinite(amountValue) && amountValue > 0

  /** Sube (negativo) o baja todo el cheque y lo deja guardado para las siguientes impresiones. */
  async function handleNudge(deltaMm: number): Promise<void> {
    if (!sheet) return
    await saveSheet(nudgeSheet(sheet, deltaMm))
  }

  async function saveSheet(next: SheetCalibration): Promise<void> {
    try {
      await window.api.sheet.saveCalibration(printer, next)
      setSheet(next)
    } catch (err) {
      await alert(errorMessage(err), { title: 'No se guardó el ajuste', tone: 'error' })
    }
  }

  // Cuánto se ha movido respecto a la calibración de fábrica (positivo = más abajo).
  const nudged = sheet ? sheetNudgeMm(sheet) : 0
  const nudgeLabel =
    nudged === 0 ? 'Como viene de fábrica' : `${Math.abs(nudged)} mm más ${nudged < 0 ? 'arriba' : 'abajo'}`

  async function handlePrint(): Promise<void> {
    if (busy) return
    const typed = personName.trim().toLowerCase()
    const person = people.find((p) => p.name.trim().toLowerCase() === typed)
    if (!person) {
      await alert(
        `Ese nombre no está en el catálogo. Elige uno de la lista o agrégalo primero en "${modeTitle(mode)}".`,
        { title: `${modeSingular(mode)} no encontrado`, tone: 'warning' }
      )
      return
    }
    if (!amountValid) {
      await alert('Escribe un monto mayor a cero.', { title: 'Falta el monto', tone: 'warning' })
      return
    }
    setBusy(true)
    try {
      const record = await window.api.sheet.insert({
        personId: person.id,
        personName: person.name,
        personType: mode,
        amountCents: toCents(amountValue),
        checkDate: date,
        concept: '',
        checkNumber: ''
      })
      try {
        await window.api.sheet.print(printer, record.id)
      } catch (err) {
        await alert(
          `El cheque quedó guardado, pero no se pudo imprimir:\n${errorMessage(err)}\n\nPuedes imprimirlo después desde "Historial".`,
          { title: 'No se imprimió', tone: 'error' }
        )
        return
      }
      addToast({ title: `Cheque enviado a la impresora: ${person.name}`, color: 'success', timeout: 4000 })
      setPersonName('')
      setAmountText('')
      personRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-7">
      <div className="panel-lista space-y-6 p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <span className="text-[15px] font-semibold text-ink-700">¿A quién se le paga?</span>
          <CatalogToggle mode={mode} onChange={onModeChange} />
        </div>

        <div>
          <label className={LABEL}>{modeSingular(mode)}</label>
          <SearchableCombo
            inputRef={personRef}
            value={personName}
            onChange={setPersonName}
            items={people.map((p) => p.name)}
            placeholder="Escribe el nombre..."
            onConfirm={() => amountRef.current?.focus()}
            inputClassName="form-input h-14 w-full rounded-2xl px-5 text-[1.25rem]"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <label className={LABEL}>Monto</label>
            <Input
              ref={amountRef}
              aria-label="Monto"
              inputMode="decimal"
              placeholder="0.00"
              radius="lg"
              value={amountText}
              startContent={<span className="text-[1.25rem] text-ink-400">$</span>}
              onFocus={(e) => e.target.select()}
              onValueChange={(v) => /^[0-9]*[.,]?[0-9]{0,2}$/.test(v) && setAmountText(v)}
              onKeyDown={(e) => e.key === 'Enter' && handlePrint()}
              classNames={{ inputWrapper, input: 'text-[1.25rem] font-medium' }}
            />
          </div>
          <div>
            <label className={LABEL}>Fecha</label>
            <DatePicker
              aria-label="Fecha"
              radius="lg"
              showMonthAndYearPickers
              value={toDateValue(date)}
              onChange={(d) => d && setDate(String(d))}
              classNames={{ inputWrapper, input: 'text-[1.125rem]' }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-brand-200 bg-brand-50 px-6 py-4 text-[1.125rem] font-semibold text-brand-800">
          {amountValid ? `(${amountToPesosText(amountValue)})` : '—'}
        </div>
      </div>

      <Button
        color="primary"
        radius="full"
        size="lg"
        isLoading={busy}
        startContent={!busy && <Printer size={22} />}
        className="h-16 w-full text-[1.125rem] font-semibold shadow-boton"
        onPress={handlePrint}
      >
        Imprimir cheque
      </Button>
      <p className="text-center text-[13px] text-ink-500">
        {printer === 'inkjet'
          ? 'Pon el cheque parado en la bandeja de atrás de la Epson, con el frente hacia ti y centrado: aprieta las dos guías azules contra el cheque.'
          : 'Mete el cheque por la entrada de hojas sueltas, derecho y con la orilla izquierda pegada a la guía.'}
      </p>

      <div className="card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <div className="text-[14px] font-semibold text-ink-700">¿Sale todo muy arriba o muy abajo?</div>
          <div className="text-[13px] text-ink-500">
            Mueve todo el cheque {SHEET_NUDGE_MM} mm por clic; se queda guardado. Ahora: {nudgeLabel}.
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="flat"
            radius="full"
            isDisabled={!sheet}
            startContent={<ArrowUp size={16} />}
            className="font-semibold"
            onPress={() => handleNudge(-SHEET_NUDGE_MM)}
          >
            Subir {SHEET_NUDGE_MM} mm
          </Button>
          <Button
            variant="flat"
            radius="full"
            isDisabled={!sheet}
            startContent={<ArrowDown size={16} />}
            className="font-semibold"
            onPress={() => handleNudge(SHEET_NUDGE_MM)}
          >
            Bajar {SHEET_NUDGE_MM} mm
          </Button>
        </div>
      </div>
    </div>
  )
}

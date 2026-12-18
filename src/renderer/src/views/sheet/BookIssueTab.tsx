import { createRef, useEffect, useRef, useState } from 'react'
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
import { BOOK_SLOTS, SHEET_NUDGE_MM, nudgeSheet, sheetNudgeMm } from '@shared/sheetLayout'
import type { Ejidatario, SheetCalibration, Worker } from '@shared/types'
import { CatalogToggle, todayIso } from './common'

type Person = Worker | Ejidatario

interface Slot {
  personName: string
  amountText: string
}

const EMPTY_SLOT: Slot = { personName: '', amountText: '' }
const emptySlots = (): Slot[] => Array.from({ length: BOOK_SLOTS }, () => ({ ...EMPTY_SLOT }))

const toDateValue = (iso: string): DatePickerProps['value'] =>
  parseDate(iso) as unknown as DatePickerProps['value']

const LABEL = 'mb-2 block text-[14px] font-semibold text-ink-700'
const inputWrapper =
  'h-14 rounded-2xl border-[1.5px] border-surface-border bg-white px-5 shadow-none data-[hover=true]:border-ink-200 group-data-[focus=true]:border-brand-500 group-data-[focus=true]:ring-4 group-data-[focus=true]:ring-brand-100'

function amountOf(slot: Slot): number {
  return slot.amountText.trim() === '' ? 0 : Number(slot.amountText.replace(',', '.'))
}

const isBlank = (slot: Slot): boolean => slot.personName.trim() === '' && slot.amountText.trim() === ''

interface BookIssueTabProps {
  mode: CatalogMode
  onModeChange: (mode: CatalogMode) => void
}

/**
 * Libro: cada hoja trae 3 cheques unidos y pasa una sola vez por la Epson, así que se llenan los
 * 3 y se imprimen juntos. Un lugar vacío sale en blanco (la hoja se puede volver a meter después).
 */
export default function BookIssueTab({ mode, onModeChange }: BookIssueTabProps): JSX.Element {
  const { alert, confirm } = useDialogs()
  const [people, setPeople] = useState<Person[]>([])
  const [slots, setSlots] = useState<Slot[]>(emptySlots)
  const [date, setDate] = useState(todayIso())
  const [busy, setBusy] = useState(false)
  const [sheet, setSheet] = useState<SheetCalibration | null>(null)
  const personRefs = useRef(Array.from({ length: BOOK_SLOTS }, () => createRef<HTMLInputElement>())).current
  const amountRefs = useRef(Array.from({ length: BOOK_SLOTS }, () => createRef<HTMLInputElement>())).current

  useEffect(() => {
    window.api.sheet.loadCalibration('book').then(setSheet)
  }, [])

  useEffect(() => {
    const api = mode === 'ejidatarios' ? window.api.ejidatarios : window.api.workers
    api.listActive().then(setPeople)
  }, [mode])

  function patchSlot(i: number, patch: Partial<Slot>): void {
    setSlots((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  }

  async function handleNudge(deltaMm: number): Promise<void> {
    if (!sheet) return
    const next = nudgeSheet(sheet, deltaMm)
    try {
      await window.api.sheet.saveCalibration('book', next)
      setSheet(next)
    } catch (err) {
      await alert(errorMessage(err), { title: 'No se guardó el ajuste', tone: 'error' })
    }
  }

  const nudged = sheet ? sheetNudgeMm(sheet) : 0
  const nudgeLabel =
    nudged === 0 ? 'Como viene de fábrica' : `${Math.abs(nudged)} mm más ${nudged < 0 ? 'arriba' : 'abajo'}`

  async function handlePrint(): Promise<void> {
    if (busy) return
    const chosen: (Person | null)[] = []
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i]
      if (isBlank(slot)) {
        chosen.push(null)
        continue
      }
      const typed = slot.personName.trim().toLowerCase()
      const person = people.find((p) => p.name.trim().toLowerCase() === typed)
      if (!person) {
        await alert(
          `Cheque ${i + 1}: ese nombre no está en el catálogo. Elige uno de la lista o agrégalo primero en "${modeTitle(mode)}".`,
          { title: `${modeSingular(mode)} no encontrado`, tone: 'warning' }
        )
        return
      }
      const amount = amountOf(slot)
      if (!(Number.isFinite(amount) && amount > 0)) {
        await alert(`Cheque ${i + 1}: escribe un monto mayor a cero.`, { title: 'Falta el monto', tone: 'warning' })
        return
      }
      chosen.push(person)
    }
    if (chosen.every((p) => p === null)) {
      await alert('Llena al menos un cheque.', { title: 'Hoja vacía', tone: 'warning' })
      return
    }
    const blanks = chosen.flatMap((p, i) => (p ? [] : [i + 1]))
    if (blanks.length > 0) {
      const which = blanks.length === 1 ? `El cheque ${blanks[0]} se queda` : `Los cheques ${blanks.join(' y ')} se quedan`
      const ok = await confirm(`${which} en blanco. ¿Imprimir la hoja así?`)
      if (!ok) return
    }

    setBusy(true)
    try {
      const ids: (string | null)[] = []
      for (let i = 0; i < chosen.length; i++) {
        const person = chosen[i]
        if (!person) {
          ids.push(null)
          continue
        }
        const record = await window.api.sheet.insert({
          personId: person.id,
          personName: person.name,
          personType: mode,
          amountCents: toCents(amountOf(slots[i])),
          checkDate: date,
          concept: '',
          checkNumber: '',
          bookSlot: i + 1
        })
        ids.push(record.id)
      }
      try {
        await window.api.sheet.printBook(ids)
      } catch (err) {
        await alert(
          `Los cheques quedaron guardados, pero no se pudo imprimir:\n${errorMessage(err)}\n\nPuedes imprimirlos después desde "Historial".`,
          { title: 'No se imprimió', tone: 'error' }
        )
        return
      }
      addToast({ title: 'Hoja enviada a la impresora', color: 'success', timeout: 4000 })
      setSlots(emptySlots())
      personRefs[0].current?.focus()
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

        <div className="max-w-xs">
          <label className={LABEL}>Fecha de los 3 cheques</label>
          <DatePicker
            aria-label="Fecha"
            radius="lg"
            showMonthAndYearPickers
            value={toDateValue(date)}
            onChange={(d) => d && setDate(String(d))}
            classNames={{ inputWrapper, input: 'text-[1.125rem]' }}
          />
        </div>

        {slots.map((slot, i) => {
          const amount = amountOf(slot)
          const valid = Number.isFinite(amount) && amount > 0
          return (
            <div key={i} className="rounded-3xl border border-surface-border bg-white/70 p-6">
              <div className="mb-4 text-[13px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                Cheque {i + 1} {i === 0 ? '(el de arriba)' : i === BOOK_SLOTS - 1 ? '(el de abajo)' : '(el de en medio)'}
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-[2fr_1fr]">
                <div>
                  <label className={LABEL}>{modeSingular(mode)}</label>
                  <SearchableCombo
                    inputRef={personRefs[i]}
                    value={slot.personName}
                    onChange={(v) => patchSlot(i, { personName: v })}
                    items={people.map((p) => p.name)}
                    placeholder="Escribe el nombre..."
                    onConfirm={() => amountRefs[i].current?.focus()}
                    inputClassName="form-input h-14 w-full rounded-2xl px-5 text-[1.125rem]"
                  />
                </div>
                <div>
                  <label className={LABEL}>Monto</label>
                  <Input
                    ref={amountRefs[i]}
                    aria-label={`Monto del cheque ${i + 1}`}
                    inputMode="decimal"
                    placeholder="0.00"
                    radius="lg"
                    value={slot.amountText}
                    startContent={<span className="text-[1.125rem] text-ink-400">$</span>}
                    onFocus={(e) => e.target.select()}
                    onValueChange={(v) => /^[0-9]*[.,]?[0-9]{0,2}$/.test(v) && patchSlot(i, { amountText: v })}
                    onKeyDown={(e) => e.key === 'Enter' && personRefs[i + 1]?.current?.focus()}
                    classNames={{ inputWrapper, input: 'text-[1.125rem] font-medium' }}
                  />
                </div>
              </div>
              <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50 px-5 py-3 text-[15px] font-semibold text-brand-800">
                {valid ? `(${amountToPesosText(amount)})` : isBlank(slot) ? 'Vacío: sale en blanco' : '—'}
              </div>
            </div>
          )
        })}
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
        Imprimir hoja ({BOOK_SLOTS} cheques)
      </Button>
      <p className="text-center text-[13px] text-ink-500">
        Pon la hoja en la bandeja de atrás de la Epson con los cheques acostados (como se leen), el frente hacia ti y de
        cabeza: el cheque de arriba va hacia abajo, porque entra primero. Abre las guías azules hasta las orillas.
      </p>

      <div className="card flex flex-wrap items-center justify-between gap-4 px-6 py-4">
        <div>
          <div className="text-[14px] font-semibold text-ink-700">¿Sale todo muy arriba o muy abajo?</div>
          <div className="text-[13px] text-ink-500">
            Mueve los 3 cheques {SHEET_NUDGE_MM} mm por clic; se queda guardado. Ahora: {nudgeLabel}.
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

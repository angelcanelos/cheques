import { Fragment, useEffect, useState } from 'react'
import { Button, Input, Select, SelectItem, Switch, addToast } from '@heroui/react'
import { Image as ImageIcon, Printer, RotateCcw, Save } from 'lucide-react'
import { useDialogs } from '../../components/Dialogs'
import { errorMessage } from '../../lib/errors'
import { SHEET_FIELD_LABELS, SHEET_FIELD_ORDER, defaultSheetCalibration } from '@shared/sheetLayout'
import type {
  DriverPaper,
  FieldAlign,
  SheetCalibration,
  SheetDateFormat,
  SheetField,
  SheetFieldKey,
  SheetLetterStyle,
  SheetInkjetFeed,
  SheetInkjetSettings,
  SheetPrinterKind,
  CalibrationSettings,
  SheetLine2
} from '@shared/types'
import { SheetPreview } from './common'

const inputClasses = {
  inputWrapper: 'h-10 min-h-10 bg-surface-muted shadow-none px-3',
  input: 'text-[14px]'
}
const selectClasses = { trigger: 'h-10 min-h-10 bg-surface-muted shadow-none' }

function Num({
  label,
  value,
  onChange,
  step = 0.5,
  outside
}: {
  label: string
  value: number
  onChange: (n: number) => void
  step?: number
  outside?: boolean
}): JSX.Element {
  return (
    <Input
      type="number"
      aria-label={label}
      label={outside ? label : undefined}
      labelPlacement={outside ? 'outside' : undefined}
      radius="lg"
      size="sm"
      step={step}
      value={String(value)}
      onValueChange={(v) => onChange(Number(v))}
      classNames={inputClasses}
    />
  )
}

const DATE_FORMATS: { key: SheetDateFormat; label: string }[] = [
  { key: 'numeric', label: '16/12/2026' },
  { key: 'short', label: '16/DIC/2026' },
  { key: 'long', label: '16 DE DICIEMBRE DE 2026' }
]

const TH = 'pb-2 text-left text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500'

export default function SheetCalibrationTab({ printer }: { printer: SheetPrinterKind }): JSX.Element {
  const { alert, confirm } = useDialogs()
  const [sheet, setSheet] = useState<SheetCalibration | null>(null)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [hasReference, setHasReference] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const [print, setPrint] = useState<CalibrationSettings | null>(null)
  const [printers, setPrinters] = useState<{ name: string; displayName: string }[]>([])

  useEffect(() => {
    window.api.sheet.loadCalibration(printer).then(setSheet)
    window.api.calibration
      .listPrinters()
      .then(setPrinters)
      .catch(() => setPrinters([]))
    window.api.calibration.load().then(setPrint)
    window.api.sheet.hasReference().then(setHasReference)
  }, [printer])

  useEffect(() => {
    if (!sheet) return
    let cancelled = false
    const timer = setTimeout(() => {
      window.api.sheet.preview(printer, null, sheet).then((html) => !cancelled && setPreviewHtml(html))
    }, 120)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [printer, sheet, refreshKey])

  if (!sheet) return <div className="text-ink-500">Cargando calibración…</div>

  function patch(changes: Partial<SheetCalibration>): void {
    setSheet((prev) => (prev ? { ...prev, ...changes } : prev))
  }

  function patchInkjet(changes: Partial<SheetInkjetSettings>): void {
    setSheet((prev) => (prev ? { ...prev, inkjet: { ...prev.inkjet, ...changes } } : prev))
  }

  function updateField(key: SheetFieldKey, changes: Partial<SheetField>): void {
    setSheet((prev) =>
      prev
        ? {
            ...prev,
            fields: {
              ...prev.fields,
              [key]: { ...prev.fields[key], ...changes }
            }
          }
        : prev
    )
  }

  function updateLine(key: SheetFieldKey, index: number, changes: Partial<SheetLine2>): void {
    setSheet((prev) => {
      const field = prev?.fields[key]
      if (!prev || !field?.moreLines) return prev
      const moreLines = field.moreLines.map((line, i) => (i === index ? { ...line, ...changes } : line))
      return {
        ...prev,
        fields: { ...prev.fields, [key]: { ...field, moreLines } }
      }
    })
  }

  async function handleSave(): Promise<void> {
    if (!sheet) return
    await window.api.sheet.saveCalibration(printer, sheet)
    addToast({
      title: 'Calibración guardada',
      color: 'success',
      timeout: 2500
    })
  }

  async function handleTest(): Promise<void> {
    if (!sheet) return
    try {
      await window.api.sheet.testPrint(sheet)
      addToast({
        title: 'Hoja de prueba enviada',
        description: 'Se imprime con estos valores aunque no estén guardados.',
        color: 'success',
        timeout: 4000
      })
    } catch (err) {
      await alert(errorMessage(err), {
        title: 'No se pudo imprimir la prueba',
        tone: 'error'
      })
    }
  }

  async function handleReset(): Promise<void> {
    if (
      !(await confirm(
        '¿Regresar todas las posiciones a la calibración inicial? (No se guarda hasta que presiones Guardar.)'
      ))
    )
      return
    setSheet(defaultSheetCalibration(printer))
  }

  async function handlePickReference(): Promise<void> {
    if (await window.api.sheet.pickReference()) {
      setHasReference(true)
      setRefreshKey((k) => k + 1)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="flat" radius="full" startContent={<RotateCcw size={16} />} onPress={handleReset}>
          Calibración inicial
        </Button>
        <Button variant="flat" radius="full" startContent={<Printer size={16} />} onPress={handleTest}>
          Imprimir hoja de prueba
        </Button>
        <Button
          color="primary"
          radius="full"
          className="font-semibold shadow-boton"
          startContent={<Save size={16} />}
          onPress={handleSave}
        >
          Guardar
        </Button>
      </div>

      <div className="panel-lista p-5">
        <div className="flex justify-center">
          <SheetPreview html={previewHtml} maxWidthPx={1150} />
        </div>
        {!hasReference && (
          <p className="mt-3 text-center text-[13px] text-ink-500">
            Carga el escaneo de la hoja con el cheque para verlo de fondo.
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card overflow-x-auto p-6">
          <table className="w-full border-separate border-spacing-x-2 border-spacing-y-1.5">
            <thead>
              <tr>
                <th className={TH}>Dato</th>
                <th className={TH}>Imprimir</th>
                <th className={`${TH} w-[92px]`}>X (mm)</th>
                <th className={`${TH} w-[92px]`}>Y (mm)</th>
                <th className={`${TH} w-[80px]`}>Tamaño</th>
                <th className={`${TH} w-[92px]`}>Ancho</th>
                <th className={`${TH} w-[130px]`}>Alinear</th>
              </tr>
            </thead>
            <tbody>
              {SHEET_FIELD_ORDER.map((key) => {
                const f = sheet.fields[key]
                const label = SHEET_FIELD_LABELS[key]
                return (
                  <Fragment key={key}>
                    <tr className={f.enabled ? '' : 'opacity-50'}>
                      <td className="text-[14px] font-medium text-ink-900">{label}</td>
                      <td>
                        <Switch
                          size="sm"
                          isSelected={f.enabled}
                          onValueChange={(v) => updateField(key, { enabled: v })}
                          aria-label={`Imprimir ${label}`}
                        />
                      </td>
                      <td>
                        <Num label={`${label} X`} value={f.xMm} onChange={(n) => updateField(key, { xMm: n })} />
                      </td>
                      <td>
                        <Num label={`${label} Y`} value={f.yMm} onChange={(n) => updateField(key, { yMm: n })} />
                      </td>
                      <td>
                        <Num
                          label={`${label} tamaño`}
                          step={0.5}
                          value={f.fontSizePt}
                          onChange={(n) => updateField(key, { fontSizePt: n })}
                        />
                      </td>
                      <td>
                        <Num
                          label={`${label} ancho`}
                          value={f.maxWidthMm}
                          onChange={(n) => updateField(key, { maxWidthMm: Math.max(1, n) })}
                        />
                      </td>
                      <td>
                        <Select
                          aria-label={`${label} alineación`}
                          size="sm"
                          radius="lg"
                          disallowEmptySelection
                          selectedKeys={[f.align]}
                          onSelectionChange={(keys) =>
                            updateField(key, {
                              align: String(Array.from(keys)[0] ?? 'left') as FieldAlign
                            })
                          }
                          classNames={selectClasses}
                        >
                          <SelectItem key="left">Izquierda</SelectItem>
                          <SelectItem key="center">Centro</SelectItem>
                          <SelectItem key="right">Derecha</SelectItem>
                        </Select>
                      </td>
                    </tr>
                    {f.moreLines?.map((line, i) => (
                      <tr key={i} className={f.enabled ? '' : 'opacity-50'}>
                        <td className="pl-4 text-[13px] text-ink-500">↳ {i + 2}º renglón</td>
                        <td />
                        <td>
                          <Num
                            label={`${label} renglón ${i + 2} X`}
                            value={line.xMm}
                            onChange={(n) => updateLine(key, i, { xMm: n })}
                          />
                        </td>
                        <td>
                          <Num
                            label={`${label} renglón ${i + 2} Y`}
                            value={line.yMm}
                            onChange={(n) => updateLine(key, i, { yMm: n })}
                          />
                        </td>
                        <td />
                        <td>
                          <Num
                            label={`${label} renglón ${i + 2} ancho`}
                            value={line.maxWidthMm}
                            onChange={(n) => updateLine(key, i, { maxWidthMm: Math.max(1, n) })}
                          />
                        </td>
                        <td />
                      </tr>
                    ))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
          <p className="mt-4 text-[12.5px] leading-relaxed text-ink-400">
            X / Y se miden en milímetros desde la esquina de arriba a la izquierda de la hoja; Y es la parte de arriba
            de la letra. &quot;Ancho&quot; es el espacio disponible: el nombre del talón nunca pasa de ese ancho: si no
            cabe sigue en el renglón de abajo. Los demás datos, si no caben, se hacen más chicos.
          </p>
        </div>

        <div className="space-y-6">
          <div className="card space-y-5 p-6">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.12em] text-ink-400">Toda la hoja</h2>
            {sheet.printer === 'dotMatrix' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Num
                    outside
                    label="Ajuste X (mm)"
                    value={sheet.offsetXMm}
                    onChange={(n) => patch({ offsetXMm: n })}
                  />
                  <Num
                    outside
                    label="Ajuste Y (mm)"
                    value={sheet.offsetYMm}
                    onChange={(n) => patch({ offsetYMm: n })}
                  />
                </div>
                <p className="text-[12.5px] text-ink-400">
                  Corrige el corrimiento de la impresora: mueve todos los datos a la vez (positivo = a la derecha /
                  hacia abajo). Si todo sale 2 mm arriba, súmale 2 a Y. La vista previa no lo muestra: enseña dónde debe
                  caer cada dato.
                </p>
                <div className="grid grid-cols-2 gap-4 pt-3">
                  <Num
                    outside
                    label="Talón X (mm)"
                    value={sheet.stubOffsetXMm}
                    onChange={(n) => patch({ stubOffsetXMm: n })}
                  />
                  <Num
                    outside
                    label="Talón Y (mm)"
                    value={sheet.stubOffsetYMm}
                    onChange={(n) => patch({ stubOffsetYMm: n })}
                  />
                </div>
                <p className="text-[12.5px] text-ink-400">
                  Mueve solo lo del talón (la parte izquierda), además del ajuste de arriba. Si el talón sale 1 mm
                  arriba, súmale 1 a Y.
                </p>
              </>
            )}
            {sheet.printer !== 'dotMatrix' && (
              <div className="space-y-5">
                <Select
                  label="Impresora Epson"
                  labelPlacement="outside"
                  radius="lg"
                  size="sm"
                  disallowEmptySelection
                  selectedKeys={[sheet.inkjet.printerName || '__auto']}
                  onSelectionChange={(keys) => {
                    const key = String(Array.from(keys)[0] ?? '__auto')
                    patchInkjet({ printerName: key === '__auto' ? '' : key })
                  }}
                  classNames={selectClasses}
                  items={[
                    {
                      name: '__auto',
                      displayName: 'Buscar la Epson sola (L3251…)'
                    },
                    ...printers
                  ]}
                >
                  {(p) => <SelectItem key={p.name}>{p.displayName}</SelectItem>}
                </Select>
                {sheet.printer === 'inkjet' && (
                  <Select
                    label="¿Qué entra primero a la impresora?"
                    labelPlacement="outside"
                    radius="lg"
                    size="sm"
                    disallowEmptySelection
                    selectedKeys={[sheet.inkjet.feed]}
                    onSelectionChange={(keys) =>
                      patchInkjet({
                        feed: String(Array.from(keys)[0]) as SheetInkjetFeed
                      })
                    }
                    classNames={selectClasses}
                  >
                    <SelectItem key="stubFirst">El talón (lado izquierdo del cheque)</SelectItem>
                    <SelectItem key="chequeFirst">El lado derecho del cheque</SelectItem>
                  </Select>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <Num
                    outside
                    label="Largo del cheque (mm)"
                    value={sheet.inkjet.chequeWidthMm}
                    onChange={(n) => patchInkjet({ chequeWidthMm: n })}
                  />
                  <Num
                    outside
                    label={sheet.printer === 'book' ? 'Alto de cada cheque (mm)' : 'Alto del cheque (mm)'}
                    value={sheet.inkjet.chequeHeightMm}
                    onChange={(n) => patchInkjet({ chequeHeightMm: n })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Num
                    outside
                    label="Epson X (mm)"
                    value={sheet.inkjet.offsetXMm}
                    onChange={(n) => patchInkjet({ offsetXMm: n })}
                  />
                  <Num
                    outside
                    label="Epson Y (mm)"
                    value={sheet.inkjet.offsetYMm}
                    onChange={(n) => patchInkjet({ offsetYMm: n })}
                  />
                </div>
                {sheet.printer === 'book' ? (
                  <p className="text-[12.5px] text-ink-400">
                    La hoja del libro entra con los cheques acostados, el frente hacia ti y de cabeza (el cheque de
                    arriba entra primero); abre las guías hasta las orillas. X mueve todo a la derecha (positivo) y Y hacia abajo
                    (positivo). Para probar, imprime en una hoja carta blanca y ponla contra la luz sobre una hoja del
                    libro.
                  </p>
                ) : (
                  <p className="text-[12.5px] text-ink-400">
                    El cheque va parado, con el frente hacia ti y centrado entre las dos guías de la bandeja de atrás. X
                    mueve a lo largo del cheque (positivo = hacia la derecha del cheque) y Y a lo alto (positivo = más
                    abajo). Para probar, recorta la copia solo por abajo, a 7 cm (el cheque mide 21.6 × 7 cm).
                  </p>
                )}
              </div>
            )}
            <div className="space-y-8 pt-4">
              {sheet.printer === 'dotMatrix' && print?.printMode === 'escp' && (
                <div>
                  <div className="grid grid-cols-2 gap-4">
                    <Num
                      outside
                      label="Modo directo X (mm)"
                      value={sheet.escpOffsetXMm}
                      onChange={(n) => patch({ escpOffsetXMm: n })}
                    />
                    <Num
                      outside
                      label="Modo directo Y (mm)"
                      value={sheet.escpOffsetYMm}
                      onChange={(n) => patch({ escpOffsetYMm: n })}
                    />
                  </div>
                  <p className="mt-2 text-[12.5px] text-ink-400">
                    Solo cuando en Ajustes está el modo directo: la impresora cuenta desde donde deja cargada la hoja.
                    Si todo sale corrido parejo, corrígelo aquí.
                  </p>
                </div>
              )}
              {sheet.printer === 'dotMatrix' && print?.printMode !== 'escp' && (
                <Select
                  label="Hoja del driver"
                  labelPlacement="outside"
                  radius="lg"
                  size="sm"
                  disallowEmptySelection
                  selectedKeys={[sheet.paper]}
                  onSelectionChange={(keys) =>
                    patch({
                      paper: String(Array.from(keys)[0] ?? 'Letter') as DriverPaper
                    })
                  }
                  classNames={selectClasses}
                >
                  <SelectItem key="Letter">Carta</SelectItem>
                  <SelectItem key="A4">A4</SelectItem>
                </Select>
              )}
              <Select
                label="Letra"
                labelPlacement="outside"
                radius="lg"
                size="sm"
                disallowEmptySelection
                selectedKeys={[sheet.letterStyle]}
                onSelectionChange={(keys) =>
                  patch({
                    letterStyle: String(Array.from(keys)[0]) as SheetLetterStyle
                  })
                }
                classNames={selectClasses}
              >
                <SelectItem key="thin">Delgada, números separados (recomendada)</SelectItem>
                <SelectItem key="ajustes">Igual que en Ajustes (intensidad y negrita)</SelectItem>
              </Select>
              <Select
                label="Fecha del cheque"
                labelPlacement="outside"
                radius="lg"
                size="sm"
                disallowEmptySelection
                selectedKeys={[sheet.dateFormat]}
                onSelectionChange={(keys) =>
                  patch({
                    dateFormat: String(Array.from(keys)[0]) as SheetDateFormat
                  })
                }
                classNames={selectClasses}
              >
                {DATE_FORMATS.map((d) => (
                  <SelectItem key={d.key}>{d.label}</SelectItem>
                ))}
              </Select>
              <Select
                label="Fecha del talón"
                labelPlacement="outside"
                radius="lg"
                size="sm"
                disallowEmptySelection
                selectedKeys={[sheet.stubDateFormat]}
                onSelectionChange={(keys) =>
                  patch({
                    stubDateFormat: String(Array.from(keys)[0]) as SheetDateFormat
                  })
                }
                classNames={selectClasses}
              >
                {DATE_FORMATS.map((d) => (
                  <SelectItem key={d.key}>{d.label}</SelectItem>
                ))}
              </Select>
            </div>
          </div>

          <div className="card p-6">
            <Button
              variant="flat"
              radius="full"
              startContent={<ImageIcon size={16} />}
              className="font-semibold"
              onPress={handlePickReference}
            >
              Cargar escaneo de fondo…
            </Button>
            <p className="mt-3 text-[12.5px] text-ink-500">
              Escaneo de la hoja completa (tamaño carta) con el cheque. Solo sirve de guía en la vista previa; no se
              imprime.
            </p>
            <p className="mt-3 text-[12.5px] text-ink-500">
              El modo, la impresora y la fuente son los de <span className="font-semibold">Ajustes</span>, igual que los
              cheques normales. Con la letra delgada se ignoran la intensidad y la negrita de Ajustes.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

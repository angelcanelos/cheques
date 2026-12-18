/**
 * Cheques sueltos (Banorte, los que antes se llenaban a mano): una hoja por cheque, metida
 * a mano en la impresora de puntos. Aquí se decide qué texto va en cada lugar y en qué tamaño;
 * la impresión (Windows o directa) y la vista previa usan este mismo acomodo.
 */
import { amountToPesosText } from './amountToWords.ts'
import { escpCharWidthMm } from './escp.ts'
import { formatCheckAmount } from './format.ts'
import { PAPERS, boxStyle, fontFamily } from './windowsLayout.ts'
import type {
  CalibrationSettings,
  SheetCalibration,
  SheetDateFormat,
  SheetInkjetSettings,
  SheetPrinterKind,
  SheetField,
  SheetFieldKey,
  SheetItem,
  SheetPrintable
} from './types'

export const SHEET_CALIBRATION_VERSION = 18

/** El concepto ya no se captura, así que no aparece (su lugar en el talón queda en blanco). */
export const SHEET_FIELD_ORDER: SheetFieldKey[] = [
  'date',
  'payeeName',
  'amountNumeric',
  'amountWords',
  'stubDate',
  'stubPayee',
  'stubAmount'
]

export const SHEET_FIELD_LABELS: Record<SheetFieldKey, string> = {
  date: 'Fecha',
  payeeName: 'Páguese a (nombre)',
  amountNumeric: 'Importe $',
  amountWords: 'Cantidad con letra',
  stubDate: 'Talón: fecha',
  stubPayee: 'Talón: a favor de',
  stubConcept: 'Talón: para',
  stubAmount: 'Talón: total'
}

/**
 * Corrección de la impresora. Con la primera prueba Banorte todo salía unos 4 mm arriba y
 * 0.5 mm a la derecha de las líneas.
 */
export const SHEET_PRINTER_OFFSET_X_MM = -2.1
export const SHEET_PRINTER_OFFSET_Y_MM = 4.5
const V9_DELTA_X_MM = -0.5
const V9_DELTA_Y_MM = 4
/** Lo que mueve cada clic de "subir / bajar todo". */
export const SHEET_NUDGE_MM = 1
/** Separación extra entre los números del importe con la letra delgada. */
export const AMOUNT_LETTER_SPACING_MM = 0.3
/**
 * En modo directo la impresora cuenta desde donde deja cargada la hoja suelta (en las Epson LX,
 * unos 8.5 mm abajo de la orilla de arriba), no desde la orilla: por eso se resta.
 */
const ESCP_TOP_OF_FORM_MM = -8.5

/** Datos que van en el talón (a la izquierda); se mueven también con el ajuste del talón. */
export function isStubField(key: SheetFieldKey): boolean {
  return key.startsWith('stub')
}

/**
 * Cheque Banorte, medido sobre el escaneo de la copia de prueba (hoja carta a 200 dpi, el cheque
 * pegado arriba). Y es la parte de arriba de la letra: a 10 pt queda 3.7 mm arriba de la línea
 * donde se escribe y a 8 pt, 3 mm (la letra queda apenas encima de la línea).
 * Líneas del talón: FECHA 5.4 · A FAVOR DE 10.4 y 15.8 · PARA 21.3 y 26.5 · TOTAL 50.5;
 * el talón termina en 48.9 mm. Cheque: FECHA 24.4 · casilla $ 171–207 × 19–26 ·
 * A LA ORDEN DE 33.0 · cantidad con letra 40.0; las líneas llegan a 209 mm.
 */
/**
 * Dónde empieza el nombre del cheque. En la de puntos se quedó como se calibró; en la Epson va
 * 10 mm después de "A LA ORDEN DE:" (con el cheque real quedaba pegado a "PÁGUESE ESTE CHEQUE").
 */
const PAYEE_X_MM: Record<SheetPrinterKind, number> = { dotMatrix: 77, inkjet: 87, book: 87 }
const PAYEE_RIGHT_MM = 205

/**
 * Calibración inicial de cada módulo: "Cheques puntos" (dotMatrix) y "Emitir cheque" (inkjet,
 * la Epson). Cada uno guarda la suya.
 */
export function defaultSheetCalibration(printer: SheetPrinterKind = 'dotMatrix'): SheetCalibration {
  const payeeX = PAYEE_X_MM[printer]
  return {
    version: SHEET_CALIBRATION_VERSION,
    escpOffsetXMm: 0,
    escpOffsetYMm: ESCP_TOP_OF_FORM_MM,
    paper: 'Letter',
    offsetXMm: SHEET_PRINTER_OFFSET_X_MM,
    offsetYMm: SHEET_PRINTER_OFFSET_Y_MM,
    stubOffsetXMm: 0,
    stubOffsetYMm: 0,
    dateFormat: 'short',
    stubDateFormat: 'numeric',
    letterStyle: 'thin',
    printer,
    inkjet: printer === 'book' ? defaultBookSettings() : defaultInkjetSettings(),
    fields: {
      date: { enabled: true, xMm: 112, yMm: 20.7, fontSizePt: 10, align: 'left', maxWidthMm: 50 },
      payeeName: { enabled: true, xMm: payeeX, yMm: 29.3, fontSizePt: 10, align: 'left', maxWidthMm: PAYEE_RIGHT_MM - payeeX },
      amountNumeric: { enabled: true, xMm: 175, yMm: 20.7, fontSizePt: 10, align: 'left', maxWidthMm: 30 },
      amountWords: { enabled: true, xMm: 57, yMm: 36.3, fontSizePt: 10, align: 'left', maxWidthMm: 148 },
      stubDate: { enabled: true, xMm: 16.5, yMm: 2.4, fontSizePt: 8, align: 'left', maxWidthMm: 30 },
      // Los anchos dejan ~2 mm de margen para que nada se salga del talón hacia el cheque.
      // Si el nombre es largo sigue hacia abajo: renglón de abajo de A FAVOR DE y los de PARA
      // (que ya no se usa).
      stubPayee: {
        enabled: true,
        xMm: 21,
        yMm: 7.4,
        fontSizePt: 8,
        align: 'left',
        maxWidthMm: 26,
        moreLines: [
          { xMm: 9.5, yMm: 12.8, maxWidthMm: 37.5 },
          { xMm: 15, yMm: 18.3, maxWidthMm: 32 },
          { xMm: 9.5, yMm: 23.5, maxWidthMm: 37.5 }
        ]
      },
      stubConcept: {
        enabled: true,
        xMm: 15,
        yMm: 18.3,
        fontSizePt: 8,
        align: 'left',
        maxWidthMm: 32,
        moreLines: [{ xMm: 9.5, yMm: 23.5, maxWidthMm: 37.5 }]
      },
      stubAmount: { enabled: true, xMm: 47.5, yMm: 47.5, fontSizePt: 8, align: 'right', maxWidthMm: 21 }
    }
  }
}

/**
 * Epson de tinta (L3251): el cheque entra parado por la bandeja de atrás, centrado entre las dos guías.
 * El cheque mide 21.6 × 7 cm. Medido sobre el escaneo de un cheque real (doc0122): respecto a
 * sus orillas, el formato está 2.3 mm más a la derecha y 2.3 mm más abajo que en la copia de
 * prueba, y va un poco inclinado (a la derecha sube ~1 mm en 20 cm).
 */
const INKJET_ORIGIN_X_MM = -2.3
const INKJET_ORIGIN_Y_MM = -2.3
/**
 * Inclinación del formato en el cheque real (−4.9 mm/m) más la de la Epson al jalar el cheque
 * parado: en dos pruebas lo de la derecha salía ~1.5 mm arriba (+9.5 mm/m).
 */
const INKJET_SKEW_MM_PER_M = 4.6
/**
 * Pruebas 2 y 3 en la L3251 (copias del cheque real a 21.6 × 7 cm): salía 1.1–1.3 mm de más hacia
 * la derecha; en lo alto se compensa lo que baja la corrección de la inclinación.
 */
const INKJET_OFFSET_X_MM = -1.4
/** Cuarta prueba: todo 1 mm más arriba (quedaba al ras de las líneas), menos el importe de la casilla. */
const INKJET_OFFSET_Y_MM = -1.6
const INKJET_AMOUNT_OFFSET_Y_MM = 1

export function defaultInkjetSettings(): SheetInkjetSettings {
  return {
    printerName: '',
    chequeWidthMm: 216,
    chequeHeightMm: 70,
    originXMm: INKJET_ORIGIN_X_MM,
    originYMm: INKJET_ORIGIN_Y_MM,
    skewYMmPerM: INKJET_SKEW_MM_PER_M,
    amountOffsetYMm: INKJET_AMOUNT_OFFSET_Y_MM,
    feed: 'stubFirst',
    offsetXMm: INKJET_OFFSET_X_MM,
    offsetYMm: INKJET_OFFSET_Y_MM
  }
}

// Segunda prueba (contra la luz): todo quedaba al ras de las líneas; 1 mm más arriba.
const BOOK_OFFSET_Y_MM = -2

/** Cuántos cheques trae cada hoja del libro. */
export const BOOK_SLOTS = 3

/**
 * Libro (hoja con 3 cheques unidos, 21.6 cm de ancho = ancho carta): entra a la Epson acostada,
 * como viene, con el cheque de arriba por delante. Medido sobre el escaneo de una hoja
 * (img20261217_13155557): cada cheque mide 7 cm de alto y su formato es el del cheque suelto,
 * 0.7 mm más a la izquierda y 0.3 mm más abajo respecto a sus orillas. Todavía sin prueba
 * impresa: X/Y se afinan con la primera hoja.
 */
export function defaultBookSettings(): SheetInkjetSettings {
  return {
    printerName: '',
    chequeWidthMm: 216,
    chequeHeightMm: 70,
    originXMm: INKJET_ORIGIN_X_MM + 0.7,
    originYMm: INKJET_ORIGIN_Y_MM - 0.3,
    skewYMmPerM: 0,
    // Importe de la casilla $: en la segunda prueba subió de más (+1 mm) y en la tercera quedó un
    // pelín abajo (−0.5 mm).
    amountOffsetYMm: 1.5,
    feed: 'topFirst',
    offsetXMm: 0,
    // Igual que en el cheque suelto: 1 mm arriba para no quedar al ras de las líneas.
    offsetYMm: BOOK_OFFSET_Y_MM
  }
}

/** Los que imprimen en la Epson (cheque suelto y libro). */
export function usesEpson(printer: SheetPrinterKind): boolean {
  return printer !== 'dotMatrix'
}

/**
 * Mezcla lo guardado con la calibración inicial (por si faltan datos). Una calibración de antes
 * de la v8 era del cheque Santander: se cambia por la del Banorte y solo se conservan la hoja del
 * driver, los formatos de fecha y el ajuste del modo directo.
 */
export function normalizeSheetCalibration(
  stored: Partial<SheetCalibration> | null,
  printer: SheetPrinterKind = 'dotMatrix'
): SheetCalibration {
  const defaults = defaultSheetCalibration(printer)
  if (!stored) return defaults
  if ((stored.version ?? 1) < 8) {
    const keep: Partial<SheetCalibration> = {}
    for (const key of ['paper', 'dateFormat', 'stubDateFormat', 'escpOffsetXMm', 'escpOffsetYMm'] as const) {
      if (stored[key] !== undefined) (keep as Record<string, unknown>)[key] = stored[key]
    }
    return { ...defaults, ...keep, printer }
  }
  const fields = { ...defaults.fields }
  for (const key of SHEET_FIELD_ORDER) {
    const saved = stored.fields?.[key]
    if (!saved) continue
    const defaultLines = defaults.fields[key].moreLines
    fields[key] = {
      ...defaults.fields[key],
      ...saved,
      moreLines: defaultLines ? defaultLines.map((line, i) => ({ ...line, ...saved.moreLines?.[i] })) : undefined
    }
  }
  const result = {
    ...defaults,
    ...stored,
    version: SHEET_CALIBRATION_VERSION,
    inkjet: { ...defaults.inkjet, ...stored.inkjet },
    // Cada módulo imprime siempre en su impresora.
    printer,
    fields
  }
  // v17 -> v18: cada módulo con su calibración; en la Epson el nombre va más a la derecha.
  if ((stored.version ?? 1) < 18 && (fields.payeeName.xMm === 77 || fields.payeeName.xMm === 82)) {
    const x = PAYEE_X_MM[printer]
    fields.payeeName = { ...fields.payeeName, xMm: x, maxWidthMm: PAYEE_RIGHT_MM - x }
  }
  // v14 -> v15: inclinación de la Epson y tercera prueba (si no se había movido a mano).
  if ((stored.version ?? 1) < 15 && result.inkjet.offsetXMm === -0.8 && result.inkjet.offsetYMm === 0.2) {
    result.inkjet = {
      ...result.inkjet,
      offsetXMm: INKJET_OFFSET_X_MM,
      offsetYMm: INKJET_OFFSET_Y_MM,
      skewYMmPerM: INKJET_SKEW_MM_PER_M
    }
  }
  // v13 -> v14: corrección de la segunda prueba en la Epson (si no se había movido a mano).
  if ((stored.version ?? 1) < 14 && result.inkjet.offsetXMm === 0.5 && result.inkjet.offsetYMm === -0.5) {
    result.inkjet = {
      ...result.inkjet,
      offsetXMm: INKJET_OFFSET_X_MM,
      offsetYMm: INKJET_OFFSET_Y_MM,
      skewYMmPerM: INKJET_SKEW_MM_PER_M
    }
  }
  // v12 -> v13: medidas del cheque real (21.6 × 7 cm, escaneo doc0122).
  if ((stored.version ?? 1) < 13) {
    result.inkjet = {
      ...result.inkjet,
      chequeWidthMm: 216,
      chequeHeightMm: 70,
      originXMm: INKJET_ORIGIN_X_MM,
      originYMm: INKJET_ORIGIN_Y_MM,
      skewYMmPerM: INKJET_SKEW_MM_PER_M
    }
  }
  // v10 -> v11: corrección de la primera prueba en la Epson (si no se había movido a mano).
  if ((stored.version ?? 1) < 11 && !result.inkjet.offsetXMm && !result.inkjet.offsetYMm) {
    result.inkjet = { ...result.inkjet, offsetXMm: INKJET_OFFSET_X_MM, offsetYMm: INKJET_OFFSET_Y_MM }
  }
  // v8 -> v9: en la primera prueba Banorte todo salía 4 mm arriba; la letra pasa a ser delgada.
  if ((stored.version ?? 1) < 9) {
    result.offsetXMm = round2(result.offsetXMm + V9_DELTA_X_MM)
    result.offsetYMm = round2(result.offsetYMm + V9_DELTA_Y_MM)
    result.letterStyle = 'thin'
  }
  // v16 -> v17: todo 1 mm más arriba en la Epson, menos el importe de la casilla $ (va al final:
  // las correcciones anteriores ya dejan el valor nuevo).
  if ((stored.version ?? 1) < 17 && result.inkjet.offsetYMm !== INKJET_OFFSET_Y_MM) {
    result.inkjet = { ...result.inkjet, offsetYMm: round2(result.inkjet.offsetYMm - 1) }
  }
  return result
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Sube (negativo) o baja (positivo) todo el cheque, talón incluido, en la impresora que se esté
 * usando.
 */
export function nudgeSheet(calibration: SheetCalibration, deltaYMm: number): SheetCalibration {
  if (usesEpson(calibration.printer)) {
    const inkjet = calibration.inkjet
    return { ...calibration, inkjet: { ...inkjet, offsetYMm: round2(inkjet.offsetYMm + deltaYMm) } }
  }
  return { ...calibration, offsetYMm: round2(calibration.offsetYMm + deltaYMm) }
}

/** Cuánto se ha movido hacia abajo (mm) respecto a como viene de fábrica, en la impresora en uso. */
export function sheetNudgeMm(calibration: SheetCalibration): number {
  const now = usesEpson(calibration.printer) ? calibration.inkjet.offsetYMm : calibration.offsetYMm
  const base = { dotMatrix: SHEET_PRINTER_OFFSET_Y_MM, inkjet: INKJET_OFFSET_Y_MM, book: BOOK_OFFSET_Y_MM }[calibration.printer]
  return Math.round((now - base) * 10) / 10
}

/**
 * Para la Epson de tinta: las posiciones pasan a medirse desde la esquina del cheque (no de la
 * hoja carta de la copia) y se usa el ajuste propio de la Epson en lugar del de la de puntos.
 */
function inkjetLayoutCalibration(calibration: SheetCalibration): SheetCalibration {
  const ink = calibration.inkjet
  const amount = calibration.fields.amountNumeric
  return {
    ...calibration,
    fields: { ...calibration.fields, amountNumeric: { ...amount, yMm: amount.yMm + ink.amountOffsetYMm } },
    offsetXMm: ink.offsetXMm - ink.originXMm,
    offsetYMm: ink.offsetYMm - ink.originYMm,
    stubOffsetXMm: 0,
    stubOffsetYMm: 0
  }
}

/** Datos de un cheque acomodados para la Epson, medidos desde la esquina del cheque real. */
export function layoutInkjet(check: SheetPrintable, calibration: SheetCalibration, measure: MeasureText): SheetItem[] {
  const skew = calibration.inkjet.skewYMmPerM / 1000
  return layoutSheet(check, inkjetLayoutCalibration(calibration), measure).map((it) => ({
    ...it,
    yMm: round2(it.yMm + skew * it.xMm)
  }))
}

/**
 * Una hoja del libro: cada lugar (de arriba hacia abajo) con su cheque o vacío. Las posiciones
 * quedan medidas desde la esquina de arriba a la izquierda de la hoja.
 */
export function layoutBook(
  slots: (SheetPrintable | null)[],
  calibration: SheetCalibration,
  measure: MeasureText
): SheetItem[] {
  const pitch = calibration.inkjet.chequeHeightMm
  return slots.slice(0, BOOK_SLOTS).flatMap((check, i) =>
    check ? layoutInkjet(check, calibration, measure).map((it) => ({ ...it, yMm: round2(it.yMm + i * pitch) })) : []
  )
}

function fieldHtml(it: SheetItem, print: CalibrationSettings): string {
  const pos = { xMm: it.xMm, yMm: it.yMm, fontSizePt: it.fontSizePt, bold: true, align: it.align }
  const spacing = it.letterSpacingMm ? ` letter-spacing:${it.letterSpacingMm}mm;` : ''
  return `<div class="f" style="${boxStyle(pos, print, it.xMm, it.yMm)}${spacing}">${escapeHtml(it.text)}</div>`
}

/**
 * Letra e intensidad con que se imprime: la delgada quita la negrita y el refuerzo (una sola
 * pasada, sin trazo extra); con 'ajustes' se usa tal cual lo de Ajustes.
 */
export function sheetPrintSettings(calibration: SheetCalibration, print: CalibrationSettings): CalibrationSettings {
  if (calibration.letterStyle !== 'thin') return print
  return { ...print, printLevel: 1, boldEnabled: false }
}

/** Ajuste total según el modo de Ajustes (en modo directo se suma el de la impresora). */
export function withModeOffsets(calibration: SheetCalibration, print: CalibrationSettings): SheetCalibration {
  if (print.printMode !== 'escp') return calibration
  return {
    ...calibration,
    offsetXMm: calibration.offsetXMm + calibration.escpOffsetXMm,
    offsetYMm: calibration.offsetYMm + calibration.escpOffsetYMm
  }
}

const MONTHS = [
  'ENERO',
  'FEBRERO',
  'MARZO',
  'ABRIL',
  'MAYO',
  'JUNIO',
  'JULIO',
  'AGOSTO',
  'SEPTIEMBRE',
  'OCTUBRE',
  'NOVIEMBRE',
  'DICIEMBRE'
]

/** "2026-12-16" -> 16/12/2026 · 16/DIC/2026 · 16 DE DICIEMBRE DE 2026 */
export function formatSheetDate(iso: string, format: SheetDateFormat): string {
  const [year, month, day] = iso.split('-')
  const name = MONTHS[Number(month) - 1] ?? month
  if (format === 'long') return `${Number(day)} DE ${name} DE ${year}`
  if (format === 'short') return `${day}/${name.slice(0, 3)}/${year}`
  return `${day}/${month}/${year}`
}

/** Texto de cada dato del cheque. */
export function sheetTexts(check: SheetPrintable, calibration: SheetCalibration): Record<SheetFieldKey, string> {
  const amount = check.amountCents / 100
  const name = check.personName.toLocaleUpperCase('es-MX')
  const amountText = formatCheckAmount(amount)
  return {
    date: formatSheetDate(check.checkDate, calibration.dateFormat),
    payeeName: name,
    amountNumeric: amountText,
    amountWords: `(${amountToPesosText(amount)})`,
    stubDate: formatSheetDate(check.checkDate, calibration.stubDateFormat),
    stubPayee: name,
    stubConcept: check.concept.trim().toLocaleUpperCase('es-MX'),
    stubAmount: `$${amountText}`
  }
}

/** Mide cuánto ocupa un texto (mm) con un tamaño de letra. */
export type MeasureText = (text: string, fontSizePt: number) => number

const PT_TO_MM = 25.4 / 72

/** Ancho aproximado en letra Arial negrita (proporción de cada carácter respecto al tamaño). */
export const measureProportional: MeasureText = (text, fontSizePt) => {
  let em = 0
  for (const ch of text) {
    if (ch === ' ' || ch === '.' || ch === ',' || ch === '/' || ch === ':') em += 0.28
    else if (ch === '(' || ch === ')') em += 0.34
    else if (/[0-9$]/.test(ch)) em += 0.56
    else if (/[MW]/.test(ch)) em += 0.86
    else if (/[IJ]/.test(ch)) em += 0.3
    else if (/[a-zñ]/.test(ch)) em += 0.56
    else em += 0.72
  }
  return em * fontSizePt * PT_TO_MM
}

/** Ancho en la impresora en modo directo: todos los caracteres miden lo mismo. */
export const measureMonospace: MeasureText = (text, fontSizePt) => text.length * escpCharWidthMm(fontSizePt)

const MIN_FONT_PT = 6

interface Line {
  xMm: number
  yMm: number
  maxWidthMm: number
  align: SheetItem['align']
}

/** Reparte las palabras en los renglones; null si con este tamaño no caben todas. */
function wrapWords(words: string[], lines: Line[], fontSizePt: number, measure: MeasureText, force = false): SheetItem[] | null {
  const items: SheetItem[] = []
  let i = 0
  lines.forEach((line, n) => {
    const last = n === lines.length - 1
    let text = ''
    while (i < words.length) {
      const candidate = text ? `${text} ${words[i]}` : words[i]
      // En el último renglón, si se fuerza, se pone lo que falte aunque no quepa.
      if (measure(candidate, fontSizePt) > line.maxWidthMm && !(force && last)) break
      text = candidate
      i++
    }
    if (text) items.push({ text, xMm: line.xMm, yMm: line.yMm, fontSizePt, align: line.align })
  })
  return i === words.length ? items : null
}

/**
 * Acomoda un dato: lo deja en su tamaño si cabe; si no, sigue en los renglones de abajo (sin
 * salirse del ancho de cada uno). Solo si ni así cabe, se hace más chico.
 */
export function fitField(text: string, field: SheetField, measure: MeasureText): SheetItem[] {
  const clean = text.trim()
  if (!clean) return []
  const words = clean.split(/\s+/)
  const lines: Line[] = [
    { xMm: field.xMm, yMm: field.yMm, maxWidthMm: field.maxWidthMm, align: field.align },
    ...(field.moreLines ?? []).map((l) => ({ ...l, align: 'left' as const }))
  ]
  // Sin renglones extra el texto va completo en uno (p. ej. la fecha o el importe).
  const single = lines.length === 1
  for (let size = field.fontSizePt; size >= MIN_FONT_PT; size -= 0.5) {
    if (single) {
      if (measure(clean, size) <= field.maxWidthMm) return [{ text: clean, ...lines[0], fontSizePt: size }]
      continue
    }
    const items = wrapWords(words, lines, size, measure)
    if (items) return items
  }
  // Ni con la letra más chica cabe: se imprime así (mejor que perder el dato).
  if (single) return [{ text: clean, ...lines[0], fontSizePt: MIN_FONT_PT }]
  return wrapWords(words, lines, MIN_FONT_PT, measure, true)!
}

/** Todos los textos de un cheque ya acomodados, con el ajuste general sumado. */
export function layoutSheet(check: SheetPrintable, calibration: SheetCalibration, measure: MeasureText): SheetItem[] {
  const texts = sheetTexts(check, calibration)
  const items: SheetItem[] = []
  for (const key of SHEET_FIELD_ORDER) {
    const field = calibration.fields[key]
    if (!field.enabled) continue
    const stub = isStubField(key)
    const dx = calibration.offsetXMm + (stub ? calibration.stubOffsetXMm : 0)
    const dy = calibration.offsetYMm + (stub ? calibration.stubOffsetYMm : 0)
    const spaced = calibration.letterStyle === 'thin' && (key === 'amountNumeric' || key === 'stubAmount')
    for (const item of fitField(texts[key], field, measure)) {
      items.push({
        ...item,
        ...(spaced ? { letterSpacingMm: AMOUNT_LETTER_SPACING_MM } : {}),
        xMm: round2(item.xMm + dx),
        yMm: round2(item.yMm + dy)
      })
    }
  }
  return items
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export interface SheetHtmlOptions {
  extraCss?: string
  /** Imagen del cheque (escaneo de la hoja completa) de fondo: solo para la vista previa. */
  background?: string | null
}

/**
 * Una hoja por cheque. `print` trae la letra, la intensidad y la negrita elegidas en Ajustes
 * (igual que los cheques de forma continua).
 */
export function buildSheetHtml(
  pages: SheetItem[][],
  calibration: SheetCalibration,
  print: CalibrationSettings,
  options: SheetHtmlOptions = {}
): string {
  const paper = PAPERS[calibration.paper]
  const bg = options.background
    ? `<img class="bg" src="${options.background}" />`
    : ''
  const html = pages
    .map((items) => {
      const boxes = items.map((it) => fieldHtml(it, print)).join('')
      return `<div class="page">${bg}${boxes}</div>`
    })
    .join('')
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8" /><style>
  ${options.extraCss ?? ''}
  @page { size: ${paper.name}; margin: 0; }
  html, body { margin: 0; padding: 0; }
  .page { position: relative; width: ${paper.widthMm}mm; height: ${paper.cssHeightMm}mm; overflow: hidden; page-break-after: always; break-after: page; }
  .page:last-child { page-break-after: auto; break-after: auto; }
  .bg { position: absolute; left: 0; top: 0; width: 215.9mm; height: 279.4mm; opacity: .55; }
  .f { position: absolute; white-space: pre; line-height: 1; color: #000; font-family: ${fontFamily(print)}; }
</style></head><body>${html}</body></html>`
}

import { readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { buildEscpSheetJob } from '../shared/escp'
import {
  BOOK_SLOTS,
  buildSheetHtml,
  layoutBook,
  layoutInkjet,
  layoutSheet,
  measureMonospace,
  measureProportional,
  sheetPrintSettings,
  withModeOffsets
} from '../shared/sheetLayout'
import type { CalibrationSettings, SheetCalibration, SheetPrintable } from '../shared/types'
import { fontFaceCss } from './fonts'
import { sendRaw } from './rawPrinter'
import { printInkjetPages } from './inkjetPrint'
import { printWindowsHtml, resolveInkjetPrinter } from './windowsPrint'
import { findSheetReferenceImage } from './store'

export const SHEET_SAMPLE: SheetPrintable = {
  personName: 'ANGELICA QUIÑONEZ MEZA',
  amountCents: 1234550,
  checkDate: '2026-12-16',
  concept: ''
}

function measureFor(print: CalibrationSettings) {
  return print.printMode === 'escp' ? measureMonospace : measureProportional
}

function referenceDataUrl(): string | null {
  const path = findSheetReferenceImage()
  if (!path) return null
  try {
    const mime = extname(path).toLowerCase() === '.png' ? 'image/png' : 'image/jpeg'
    return `data:${mime};base64,${readFileSync(path).toString('base64')}`
  } catch {
    return null
  }
}

/** Vista previa de un cheque suelto sobre el escaneo (si hay uno cargado). */
export function buildSheetPreviewHtml(
  check: SheetPrintable,
  sheet: SheetCalibration,
  printSettings: CalibrationSettings
): string {
  const print = sheetPrintSettings(sheet, printSettings)
  // Los ajustes (general y del talón) corrigen el corrimiento de la impresora; en pantalla se enseña dónde
  // debe caer cada dato sobre el cheque, sin esos ajustes.
  const items = layoutSheet(check, { ...sheet, offsetXMm: 0, offsetYMm: 0, stubOffsetXMm: 0, stubOffsetYMm: 0 }, measureFor(print))
  return buildSheetHtml([items], sheet, print, {
    background: referenceDataUrl(),
    // La vista previa enseña solo el cheque (la parte de arriba de la hoja), sin barras de scroll.
    extraCss: (print.printMode === 'windows' ? fontFaceCss(print.windowsFont) : '') + 'html,body{overflow:hidden}'
  })
}

export function hasSheetReference(): boolean {
  return findSheetReferenceImage() !== null
}

/**
 * Imprime cheques sueltos, una hoja por cheque. El modo, la impresora y la fuente son los de
 * Ajustes; la intensidad también, salvo con la letra delgada de este módulo (la de fábrica).
 */
export async function printSheetChecks(
  checks: (SheetPrintable & { bookSlot?: number })[],
  sheet: SheetCalibration,
  printSettings: CalibrationSettings
): Promise<void> {
  if (checks.length === 0) return
  const print = sheetPrintSettings(sheet, printSettings)

  if (sheet.printer === 'book') {
    // Reimpresión desde el historial: cada cheque en su lugar de la hoja.
    const slots: (SheetPrintable | null)[] = Array(BOOK_SLOTS).fill(null)
    for (const c of checks) slots[Math.min(Math.max((c.bookSlot ?? 1) - 1, 0), BOOK_SLOTS - 1)] = c
    await printBookSheet(slots, sheet, printSettings)
    return
  }

  if (sheet.printer === 'inkjet') {
    // En la Epson se dibuja con Windows (.NET) para poder pedir el tamaño exacto del cheque.
    const inkPages = checks.map((c) => layoutInkjet(c, sheet, measureProportional))
    const printerName = await resolveInkjetPrinter(sheet.inkjet.printerName)
    if (!printerName) throw new Error('No se encontró la Epson. Elígela en Calibración → Impresora Epson.')
    const bold = print.boldEnabled && print.printLevel >= 2
    await printInkjetPages(inkPages, sheet.inkjet, printerName, { fontFamily: 'Arial', bold })
    return
  }

  const placed = withModeOffsets(sheet, print)
  const pages = checks.map((c) => layoutSheet(c, placed, measureFor(print)))

  if (print.printMode === 'escp') {
    // Igual que los cheques normales en modo directo: la impresora "de texto" elegida en Ajustes.
    if (!print.printerName) throw new Error('Elige la impresora en Ajustes antes de imprimir.')
    await sendRaw(print.printerName, buildEscpSheetJob(pages, print))
    return
  }

  const html = buildSheetHtml(pages, sheet, print, { extraCss: fontFaceCss(print.windowsFont) })
  await printWindowsHtml(html, { ...print, driverPaper: sheet.paper })
}

/**
 * Una hoja del libro (3 cheques unidos) en la Epson. Los lugares vacíos se quedan en blanco: la
 * misma hoja puede volver a meterse después para llenarlos.
 */
export async function printBookSheet(
  slots: (SheetPrintable | null)[],
  sheet: SheetCalibration,
  printSettings: CalibrationSettings
): Promise<void> {
  if (!slots.some(Boolean)) return
  const print = sheetPrintSettings(sheet, printSettings)
  const items = layoutBook(slots, sheet, measureProportional)
  const printerName = await resolveInkjetPrinter(sheet.inkjet.printerName)
  if (!printerName) throw new Error('No se encontró la Epson. Elígela en Calibración → Impresora Epson.')
  const bold = print.boldEnabled && print.printLevel >= 2
  await printInkjetPages([items], sheet.inkjet, printerName, { fontFamily: 'Arial', bold, bookSlots: BOOK_SLOTS })
}

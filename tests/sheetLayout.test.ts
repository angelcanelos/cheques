import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSheetHtml,
  layoutBook,
  layoutInkjet,
  defaultSheetCalibration,
  fitField,
  formatSheetDate,
  layoutSheet,
  measureMonospace,
  measureProportional,
  normalizeSheetCalibration,
  nudgeSheet,
  sheetPrintSettings,
  withModeOffsets
} from '../src/shared/sheetLayout.ts'
import { buildEscpSheetJob } from '../src/shared/escp.ts'
import type { CalibrationSettings, SheetPrintable } from '../src/shared/types.ts'

const print = {
  printMode: 'windows',
  printFont: 'sans',
  printLevel: 4,
  boldEnabled: true,
  windowsFont: 'arial'
} as CalibrationSettings

const check: SheetPrintable = {
  personName: 'Angélica Quiñonez Meza',
  amountCents: 1234550,
  checkDate: '2026-12-16',
  concept: 'pago de utilidades del ejido'
}

test('formatos de fecha', () => {
  assert.equal(formatSheetDate('2026-12-16', 'numeric'), '16/12/2026')
  assert.equal(formatSheetDate('2026-12-16', 'short'), '16/DIC/2026')
  assert.equal(formatSheetDate('2026-03-05', 'long'), '5 DE MARZO DE 2026')
})

test('el cheque lleva fecha, nombre, importe y cantidad con letra en mayúsculas', () => {
  const items = layoutSheet(check, defaultSheetCalibration(), measureProportional)
  const texts = items.map((i) => i.text)
  assert.ok(texts.includes('16/DIC/2026'))
  assert.ok(texts.includes('ANGÉLICA QUIÑONEZ MEZA'))
  assert.ok(texts.includes('12,345.50'))
  assert.ok(texts.includes('$12,345.50'))
  assert.ok(texts.some((t) => t.startsWith('(DOCE MIL') && t.endsWith('M.N.)')))
})

test('en el talón, el nombre largo pasa al segundo renglón', () => {
  const cal = defaultSheetCalibration()
  const items = fitField('ANGELICA QUIÑONEZ MEZA', cal.fields.stubPayee, measureProportional)
  assert.equal(items.length, 2)
  assert.equal(items[1].xMm, cal.fields.stubPayee.moreLines![0].xMm)
  assert.equal(items[1].yMm, cal.fields.stubPayee.moreLines![0].yMm)
  assert.equal(`${items[0].text} ${items[1].text}`, 'ANGELICA QUIÑONEZ MEZA')
})

test('un texto que no cabe y no tiene segundo renglón se hace más chico', () => {
  const field = { enabled: true, xMm: 0, yMm: 0, fontSizePt: 10, align: 'left' as const, maxWidthMm: 20 }
  const [item] = fitField('UN TEXTO BASTANTE LARGO', field, measureProportional)
  assert.ok(item.fontSizePt < 10)
})

test('el ajuste general mueve todo y los datos apagados no se imprimen', () => {
  const cal = defaultSheetCalibration()
  cal.offsetXMm = 2
  cal.offsetYMm = -1
  cal.fields.stubDate.enabled = false
  const items = layoutSheet(check, cal, measureProportional)
  const date = items.find((i) => i.text === '16/DIC/2026')!
  assert.equal(date.xMm, cal.fields.date.xMm + 2)
  assert.equal(date.yMm, cal.fields.date.yMm - 1)
  assert.ok(!items.some((i) => i.text === '16/12/2026'))
})

test('el concepto ya no se imprime en el talón', () => {
  const items = layoutSheet(check, defaultSheetCalibration(), measureProportional)
  assert.ok(!items.some((i) => i.text.includes('UTILIDADES')))
})

test('una hoja por cheque en el HTML de Windows', () => {
  const cal = defaultSheetCalibration()
  const page = layoutSheet(check, cal, measureProportional)
  const html = buildSheetHtml([page, page], cal, print)
  assert.equal((html.match(/<div class="page">/g) ?? []).length, 2)
  assert.match(html, /@page \{ size: Letter/)
})

test('modo directo: cada hoja termina con salto de página', () => {
  const cal = defaultSheetCalibration()
  const page = layoutSheet(check, cal, measureMonospace)
  const job = buildEscpSheetJob([page, page], { ...print, printMode: 'escp' })
  assert.equal(job.filter((b) => b === 0x0c).length, 2)
  assert.equal(job[job.length - 1], 0x0c)
})

test('una calibración guardada incompleta se completa con la inicial', () => {
  const cal = normalizeSheetCalibration({ version: 9, offsetYMm: 3, fields: { date: { xMm: 140 } } } as never)
  assert.equal(cal.offsetYMm, 3)
  assert.equal(cal.fields.date.xMm, 140)
  assert.equal(cal.fields.date.yMm, defaultSheetCalibration().fields.date.yMm)
  assert.equal(cal.fields.stubPayee.moreLines!.length, 3)
})

test('un nombre muy largo en el talón sigue hacia abajo sin salirse del ancho ni achicarse', () => {
  const cal = defaultSheetCalibration()
  const field = cal.fields.stubPayee
  const name = 'MARIA DE LOS ANGELES HERNANDEZ DE LA CRUZ'
  const items = fitField(name, field, measureProportional)
  assert.ok(items.length >= 3)
  assert.equal(items.map((i) => i.text).join(' '), name)
  const widths = [field.maxWidthMm, ...field.moreLines!.map((l) => l.maxWidthMm)]
  items.forEach((it, i) => {
    assert.equal(it.fontSizePt, field.fontSizePt)
    assert.ok(measureProportional(it.text, it.fontSizePt) <= widths[i])
  })
})

test('ningun dato del talón pasa de la orilla del talón (49 mm)', () => {
  const cal = defaultSheetCalibration()
  const names = ['MARISELA REYES NUÑEZ', 'MA. DE LA LUZ BLANCO REYES', 'ANGELICA QUIÑONEZ MEZA']
  for (const personName of names) {
    for (const it of layoutSheet({ ...check, personName, amountCents: 123456789 }, { ...cal, offsetXMm: 0 }, measureProportional)) {
      if (it.xMm >= 52) continue // datos del cheque
      const w = measureProportional(it.text, it.fontSizePt)
      const right = it.align === 'right' ? it.xMm : it.xMm + w
      assert.ok(right <= 48, `${it.text} llega a ${right.toFixed(1)} mm`)
    }
  }
})

test('el ajuste del talón mueve solo lo del talón', () => {
  const cal = { ...defaultSheetCalibration(), offsetXMm: 0, offsetYMm: 0, stubOffsetXMm: 1, stubOffsetYMm: 3.2 }
  const items = layoutSheet(check, cal, measureProportional)
  const stubDate = items.find((i) => i.text === '16/12/2026')!
  const date = items.find((i) => i.text === '16/DIC/2026')!
  assert.equal(stubDate.yMm, Math.round((cal.fields.stubDate.yMm + 3.2) * 100) / 100)
  assert.equal(stubDate.xMm, cal.fields.stubDate.xMm + 1)
  assert.equal(date.yMm, cal.fields.date.yMm)
  assert.equal(date.xMm, cal.fields.date.xMm)
})

test('usa la letra e intensidad de Ajustes, igual que los cheques normales', () => {
  const cal = defaultSheetCalibration()
  const page = layoutSheet(check, cal, measureProportional)
  assert.match(buildSheetHtml([page], cal, { ...print, windowsFont: 'roboto' }), /font-family: Roboto/)
  assert.match(buildSheetHtml([page], cal, { ...print, printLevel: 4, boldEnabled: true }), /font-weight:bold/)
  assert.doesNotMatch(buildSheetHtml([page], cal, { ...print, printLevel: 1, boldEnabled: false }), /font-weight:bold/)
})

test('modo directo de Ajustes: se suma el ajuste de carga de la hoja y lo del cheque no queda en negativo', () => {
  const cal = defaultSheetCalibration()
  assert.equal(withModeOffsets(cal, { ...print, printMode: 'windows' }).offsetYMm, cal.offsetYMm)
  const placed = withModeOffsets(cal, { ...print, printMode: 'escp' })
  assert.equal(placed.offsetYMm, cal.offsetYMm + cal.escpOffsetYMm)
  for (const it of layoutSheet(check, placed, measureMonospace)) {
    if (it.xMm < 52) continue // la fecha del talón queda muy arriba: la impresora la pone donde puede
    assert.ok(it.xMm >= 0 && it.yMm >= 0, `${it.text} en ${it.xMm},${it.yMm}`)
  }
})


test('una calibración guardada del cheque Santander (antes de v8) se cambia por la del Banorte', () => {
  const cal = normalizeSheetCalibration({
    version: 7,
    paper: 'A4',
    offsetXMm: 5,
    stubOffsetYMm: 3.2,
    escpOffsetYMm: -7,
    fields: { date: { xMm: 133.5 } }
  } as never)
  const def = defaultSheetCalibration()
  assert.equal(cal.version, 18)
  assert.equal(cal.paper, 'A4')
  assert.equal(cal.escpOffsetYMm, -7)
  assert.equal(cal.offsetXMm, def.offsetXMm)
  assert.equal(cal.stubOffsetYMm, 0)
  assert.deepEqual(cal.fields, def.fields)
})

test('importe del talón en el renglón TOTAL y alineado a la derecha de la columna', () => {
  const cal = defaultSheetCalibration()
  assert.equal(cal.fields.stubAmount.align, 'right')
  assert.equal(cal.fields.stubAmount.yMm, 47.5)
})

test('v8 -> v9: todo baja 4 mm, se recorre 0.5 mm a la izquierda y la letra es delgada', () => {
  const cal = normalizeSheetCalibration({ version: 8, offsetXMm: -1.6, offsetYMm: 0.5, letterStyle: 'ajustes' } as never)
  assert.equal(cal.offsetXMm, -2.1)
  assert.equal(cal.offsetYMm, 4.5)
  assert.equal(cal.letterStyle, 'thin')
  assert.equal(defaultSheetCalibration().offsetYMm, 4.5)
})

test('subir y bajar mueve todo, talón incluido, milímetro por milímetro', () => {
  const cal = defaultSheetCalibration()
  const up = nudgeSheet(nudgeSheet(cal, -1), -1)
  assert.equal(up.offsetYMm, 2.5)
  const before = layoutSheet(check, cal, measureProportional)
  const after = layoutSheet(check, up, measureProportional)
  before.forEach((it, i) => assert.equal(Math.round((it.yMm - after[i].yMm) * 100) / 100, 2))
})

test('letra delgada de fábrica: sin negrita ni refuerzo y los importes con más espacio', () => {
  const cal = defaultSheetCalibration()
  assert.equal(cal.letterStyle, 'thin')
  const thin = sheetPrintSettings(cal, print)
  assert.equal(thin.boldEnabled, false)
  assert.equal(thin.printLevel, 1)
  assert.equal(thin.windowsFont, print.windowsFont)
  const page = layoutSheet(check, cal, measureProportional)
  const html = buildSheetHtml([page], cal, thin)
  assert.doesNotMatch(html, /font-weight:bold/)
  assert.match(html, /-webkit-text-stroke:0pt/)
  assert.equal(page.find((i) => i.text === '12,345.50')!.letterSpacingMm, 0.3)
  assert.equal(page.find((i) => i.text === '$12,345.50')!.letterSpacingMm, 0.3)
  assert.equal(page.find((i) => i.text.startsWith('(DOCE'))!.letterSpacingMm, undefined)
  // Con 'ajustes' se respeta lo de Ajustes
  assert.equal(sheetPrintSettings({ ...cal, letterStyle: 'ajustes' }, print), print)
})

test('Epson de tinta: posiciones desde la esquina del cheque', () => {
  const cal = { ...defaultSheetCalibration(), printer: 'inkjet' as const }
  const items = layoutInkjet(check, cal, measureProportional)
  const date = items.find((i) => i.text === '16/DIC/2026')!
  const x = Math.round((cal.fields.date.xMm + 2.3 + cal.inkjet.offsetXMm) * 100) / 100
  assert.equal(date.xMm, x)
  const y = cal.fields.date.yMm + 2.3 + cal.inkjet.offsetYMm + 0.0046 * x
  assert.ok(Math.abs(date.yMm - y) < 0.011, `${date.yMm} vs ${y}`)
  // Nada del cheque se sale del papel
  for (const it of items) assert.ok(it.xMm >= 0 && it.xMm <= 216 && it.yMm >= 0 && it.yMm <= 70, it.text)
})

test('subir / bajar en la Epson mueve solo el ajuste de la Epson', () => {
  const cal = { ...defaultSheetCalibration(), printer: 'inkjet' as const }
  const up = nudgeSheet(cal, -1)
  assert.equal(up.inkjet.offsetYMm, cal.inkjet.offsetYMm - 1)
  assert.equal(up.offsetYMm, cal.offsetYMm)
})

test('v9 -> v10: se agrega la Epson sin tocar lo de la de puntos', () => {
  const cal = normalizeSheetCalibration({ version: 9, offsetYMm: 6.5, letterStyle: 'thin' } as never)
  assert.equal(cal.printer, 'dotMatrix')
  assert.equal(cal.offsetYMm, 6.5)
  assert.equal(cal.inkjet.chequeWidthMm, 216)
})

test('v10 -> v11: la Epson recibe la corrección de la primera prueba, salvo si ya se había movido', () => {
  const fresh = normalizeSheetCalibration({ version: 10, inkjet: { offsetXMm: 0, offsetYMm: 0 } } as never)
  assert.equal(fresh.inkjet.offsetXMm, -1.4)
  assert.equal(fresh.inkjet.offsetYMm, -1.6)
  const moved = normalizeSheetCalibration({ version: 10, inkjet: { offsetXMm: 0, offsetYMm: 2 } } as never)
  // conserva lo movido a mano (con el milímetro que sube todo en la v17)
  assert.equal(moved.inkjet.offsetYMm, 1)
})

test('v12 -> v13: medidas del cheque real (21.6 × 7 cm, formato corrido e inclinado)', () => {
  const cal = normalizeSheetCalibration({ version: 12, inkjet: { chequeWidthMm: 207, originXMm: 0, offsetXMm: 0.5, offsetYMm: -0.5 } } as never)
  assert.equal(cal.inkjet.chequeWidthMm, 216)
  assert.equal(cal.inkjet.originXMm, -2.3)
  assert.equal(cal.inkjet.originYMm, -2.3)
  // Las pruebas siguientes en la Epson ya van incluidas
  assert.equal(cal.inkjet.skewYMmPerM, 4.6)
  assert.equal(cal.inkjet.offsetXMm, -1.4)
  assert.equal(cal.inkjet.offsetYMm, -1.6)
})

test('v16 -> v17: en la Epson todo sube 1 mm menos el importe de la casilla', () => {
  const cal = normalizeSheetCalibration({ version: 16, printer: 'inkjet', inkjet: { offsetXMm: -1.4, offsetYMm: -0.6 } } as never)
  assert.equal(cal.inkjet.offsetYMm, -1.6)
  assert.equal(cal.inkjet.amountOffsetYMm, 1)
  const before = layoutInkjet(check, { ...cal, inkjet: { ...cal.inkjet, offsetYMm: -0.6, amountOffsetYMm: 0 } }, measureProportional)
  const after = layoutInkjet(check, cal, measureProportional)
  const y = (items: typeof after, text: string) => items.find((i) => i.text === text)!.yMm
  assert.equal(Math.round((y(before, 'ANGÉLICA QUIÑONEZ MEZA') - y(after, 'ANGÉLICA QUIÑONEZ MEZA')) * 100) / 100, 1)
  assert.equal(Math.round((y(before, '12,345.50') - y(after, '12,345.50')) * 100) / 100, 0)
})

test('cada módulo tiene su calibración: el nombre va en 77 mm en la de puntos y en 87 mm en la Epson', () => {
  assert.equal(defaultSheetCalibration('dotMatrix').fields.payeeName.xMm, 77)
  assert.equal(defaultSheetCalibration('inkjet').fields.payeeName.xMm, 87)
  assert.equal(defaultSheetCalibration('inkjet').fields.payeeName.maxWidthMm, 118)
  // La calibración de antes (una sola) se reparte: la Epson mueve el nombre y la de puntos lo deja.
  const old = { version: 17, printer: 'inkjet', fields: { payeeName: { xMm: 77, maxWidthMm: 128 } } } as never
  const ink = normalizeSheetCalibration(old, 'inkjet')
  const dots = normalizeSheetCalibration(old, 'dotMatrix')
  assert.equal(ink.printer, 'inkjet')
  assert.equal(ink.fields.payeeName.xMm, 87)
  assert.equal(dots.printer, 'dotMatrix')
  assert.equal(dots.fields.payeeName.xMm, 77)
  assert.equal(dots.fields.payeeName.maxWidthMm, 128)
  // Lo movido a mano se respeta
  assert.equal(normalizeSheetCalibration({ version: 17, fields: { payeeName: { xMm: 90 } } } as never, 'inkjet').fields.payeeName.xMm, 90)
})

test('libro: 3 cheques en la hoja, cada uno 7 cm más abajo; un lugar vacío no imprime nada', () => {
  const cal = defaultSheetCalibration('book')
  assert.equal(cal.printer, 'book')
  assert.equal(cal.inkjet.feed, 'topFirst')
  assert.equal(cal.inkjet.skewYMmPerM, 0)
  const check = { personName: 'ANGELICA QUIÑONEZ MEZA', amountCents: 1234550, checkDate: '2026-12-17', concept: '' }
  const one = layoutBook([check, null, null], cal, measureProportional)
  const all = layoutBook([check, check, check], cal, measureProportional)
  const third = layoutBook([null, null, check], cal, measureProportional)
  assert.equal(all.length, one.length * 3)
  one.forEach((it, i) => {
    assert.equal(third[i].xMm, it.xMm)
    assert.ok(Math.abs(third[i].yMm - it.yMm - 140) < 0.01)
  })
  // Lo de más arriba (la fecha del talón) no se sale de la hoja.
  assert.ok(Math.min(...one.map((it) => it.yMm)) > 0)
  // La calibración guardada del libro no hereda nada de la Epson del cheque suelto.
  assert.equal(normalizeSheetCalibration(null, 'book').inkjet.feed, 'topFirst')
})

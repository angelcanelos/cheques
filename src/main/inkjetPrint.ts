import type { SheetInkjetSettings, SheetItem } from '../shared/types'
import { runPowerShellScript, writeWorkFile } from './rawPrinter'

/**
 * Impresión en la Epson de tinta (L3250/L3251, driver oficial de Epson).
 *
 * El driver no acepta un tamaño de papel personalizado desde un programa: siempre toma la hoja
 * que tiene configurada (A4 o carta). Como la Epson jala el papel centrado entre las dos guías,
 * el cheque parado pasa por la franja de en medio de esa hoja; aquí se dibuja ahí, centrado, y
 * la Epson no se queja de que el papel sea más corto (lo de abajo de la hoja queda en blanco).
 * Se dibuja con .NET (System.Drawing). Las posiciones son las mismas de la vista previa: Y es la
 * parte de arriba de la letra (como en CSS con line-height 1).
 */
const PS_SCRIPT = `param([string]$JobFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$job = Get-Content -Raw -Encoding UTF8 $JobFile | ConvertFrom-Json

$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrinterSettings.PrinterName = $job.printer
if (-not $doc.PrinterSettings.IsValid) { throw "No se encontro la impresora '$($job.printer)'." }
$doc.DocumentName = 'Cheque Banorte'
$doc.DefaultPageSettings.Landscape = $false
# Escala de grises: solo tinta negra (en color, la Epson arma el negro y los grises mezclando
# colores y la letra sale con manchas magenta y naranja).
$doc.DefaultPageSettings.Color = $false
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0, 0, 0, 0)
$doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
# La hoja del libro mide lo ancho de una carta: se pide carta si el driver la tiene.
if ($job.paperKind) {
  $size = $doc.PrinterSettings.PaperSizes | Where-Object { $_.Kind.ToString() -eq $job.paperKind } | Select-Object -First 1
  if ($size) { $doc.DefaultPageSettings.PaperSize = $size }
}

$script:page = 0
$fmt = [System.Drawing.StringFormat]::GenericTypographic.Clone()
$fmt.FormatFlags = $fmt.FormatFlags -bor [System.Drawing.StringFormatFlags]::MeasureTrailingSpaces
$family = New-Object System.Drawing.FontFamily($job.fontFamily)
$style = if ($job.bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
$ascentEm = $family.GetCellAscent($style) / $family.GetEmHeight($style)

$doc.add_PrintPage({
  param($sender, $e)
  $g = $e.Graphics
  $g.PageUnit = [System.Drawing.GraphicsUnit]::Millimeter
  # Sin suavizado: puro negro, sin orillas grises que el driver pinte con tinta de color.
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
  # El origen de Graphics es la orilla imprimible: se regresa a la orilla de la hoja.
  $g.TranslateTransform(-$e.PageSettings.HardMarginX * 0.254, -$e.PageSettings.HardMarginY * 0.254)
  # El cheque pasa centrado: su franja empieza a la mitad de lo que sobra de la hoja.
  $sheetWidthMm = $e.PageBounds.Width * 0.254
  $g.TranslateTransform(($sheetWidthMm - $job.pageWidthMm) / 2, 0)
  if ($job.feed -eq 'stubFirst') { $g.TranslateTransform($job.pageWidthMm, 0); $g.RotateTransform(90) }
  elseif ($job.feed -eq 'chequeFirst') { $g.TranslateTransform(0, $job.pageHeightMm); $g.RotateTransform(-90) }

  foreach ($it in $job.pages[$script:page]) {
    $font = New-Object System.Drawing.Font($family, [single]$it.fontSizePt, $style, [System.Drawing.GraphicsUnit]::Point)
    $emMm = $it.fontSizePt * 25.4 / 72
    # CSS con line-height 1: la base de la letra queda a $job.baselineEm del alto de la letra.
    $y = $it.yMm + $job.baselineEm * $emMm - $ascentEm * $emMm
    $spacing = if ($it.letterSpacingMm) { [double]$it.letterSpacingMm } else { 0 }
    $chars = $it.text.ToCharArray()
    $widths = @()
    foreach ($c in $chars) { $widths += $g.MeasureString([string]$c, $font, 10000, $fmt).Width }
    $total = if ($spacing -gt 0) { ($widths | Measure-Object -Sum).Sum + $spacing * $chars.Length } else { $g.MeasureString($it.text, $font, 10000, $fmt).Width }
    $x = $it.xMm
    if ($it.align -eq 'right') { $x -= $total } elseif ($it.align -eq 'center') { $x -= $total / 2 }
    if ($spacing -gt 0) {
      for ($i = 0; $i -lt $chars.Length; $i++) {
        $g.DrawString([string]$chars[$i], $font, [System.Drawing.Brushes]::Black, [single]$x, [single]$y, $fmt)
        $x += $widths[$i] + $spacing
      }
    } else {
      $g.DrawString($it.text, $font, [System.Drawing.Brushes]::Black, [single]$x, [single]$y, $fmt)
    }
    $font.Dispose()
  }
  $script:page++
  $e.HasMorePages = $script:page -lt $job.pages.Count
})
$doc.Print()
Write-Output 'OK'
`

/** Base de la letra en CSS con line-height 1 (Arial: sube 0.905 y baja 0.212 de su tamaño). */
const CSS_BASELINE_EM = 0.8465

/**
 * Cheque suelto: entra parado (la franja que pasa por la Epson es tan ancha como alto el cheque).
 * Hoja del libro ('topFirst'): entra acostada, como se lee, sin girar.
 */
export async function printInkjetPages(
  pages: SheetItem[][],
  inkjet: SheetInkjetSettings,
  printerName: string,
  options: { fontFamily: string; bold: boolean; bookSlots?: number }
): Promise<void> {
  const upright = inkjet.feed !== 'topFirst'
  const job = {
    printer: printerName,
    pageWidthMm: upright ? inkjet.chequeHeightMm : inkjet.chequeWidthMm,
    pageHeightMm: upright ? inkjet.chequeWidthMm : inkjet.chequeHeightMm * (options.bookSlots ?? 1),
    paperKind: upright ? '' : 'Letter',
    feed: inkjet.feed,
    fontFamily: options.fontFamily,
    bold: options.bold,
    baselineEm: CSS_BASELINE_EM,
    pages
  }
  const jobFile = writeWorkFile('cheque-epson.json', JSON.stringify(job))
  await runPowerShellScript('epson-print.ps1', PS_SCRIPT, ['-JobFile', jobFile])
}

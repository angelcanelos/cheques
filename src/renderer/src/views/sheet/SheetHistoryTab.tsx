import { useEffect, useMemo, useState } from 'react'
import {
  Button,
  Chip,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tooltip,
  addToast
} from '@heroui/react'
import { Printer, Search, Trash2 } from 'lucide-react'
import { useDialogs } from '../../components/Dialogs'
import { centsToAmount, formatCurrency } from '../../lib/currency'
import { errorMessage } from '../../lib/errors'
import { CatalogMode, modeSingular } from '../../lib/mode'
import type { SheetCheckRecord, SheetPrinterKind } from '@shared/types'

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export default function SheetHistoryTab({
  printer,
  mode
}: {
  printer: SheetPrinterKind
  mode: CatalogMode
}): JSX.Element {
  const { alert, confirm } = useDialogs()
  const [records, setRecords] = useState<SheetCheckRecord[]>([])
  const [search, setSearch] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  async function refresh(): Promise<void> {
    setRecords(await window.api.sheet.list(mode))
  }

  useEffect(() => {
    refresh()
  }, [mode])

  const filtered = useMemo(() => {
    const q = normalize(search.trim())
    if (!q) return records
    return records.filter((r) => normalize(r.personName).includes(q))
  }, [records, search])

  async function handlePrint(record: SheetCheckRecord): Promise<void> {
    if (record.printCount > 0) {
      const ok = await confirm(
        `Este cheque ya se imprimió ${record.printCount} ${record.printCount === 1 ? 'vez' : 'veces'}. ¿Imprimirlo otra vez en un cheque nuevo?`
      )
      if (!ok) return
    }
    setBusyId(record.id)
    try {
      await window.api.sheet.print(printer, record.id)
      addToast({ title: `Enviado a la impresora: ${record.personName}`, color: 'success', timeout: 3000 })
      await refresh()
    } catch (err) {
      await alert(errorMessage(err), { title: 'No se pudo imprimir', tone: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(record: SheetCheckRecord): Promise<void> {
    if (!(await confirm(`¿Eliminar del historial el cheque de ${record.personName}?`, true))) return
    await window.api.sheet.delete(record.id)
    await refresh()
  }

  return (
    <div className="panel-lista p-5 sm:p-6">
      <Input
        aria-label="Buscar"
        placeholder="Buscar por nombre…"
        radius="full"
        isClearable
        value={search}
        onValueChange={setSearch}
        startContent={<Search className="h-[18px] w-[18px] flex-none text-ink-500" strokeWidth={2} />}
        classNames={{ inputWrapper: 'h-14 bg-surface-muted shadow-none px-4', input: 'text-[14px]' }}
      />
      <Table
        aria-label="Historial de cheques Banorte"
        removeWrapper
        isHeaderSticky
        className="mt-4"
        classNames={{
          base: 'max-h-[600px] overflow-auto',
          th: 'bg-transparent text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-500 border-b border-surface-border',
          td: 'py-3 text-[15px]'
        }}
      >
        <TableHeader>
          <TableColumn>FECHA</TableColumn>
          <TableColumn>{modeSingular(mode).toUpperCase()}</TableColumn>
          <TableColumn>MONTO</TableColumn>
          <TableColumn>ESTADO</TableColumn>
          <TableColumn width={100} align="end">
            {' '}
          </TableColumn>
        </TableHeader>
        <TableBody items={filtered} emptyContent="Todavía no hay cheques Banorte.">
          {(r) => (
            <TableRow key={r.id}>
              <TableCell>{r.checkDate.split('-').reverse().join('/')}</TableCell>
              <TableCell className="font-medium text-ink-900">{r.personName}</TableCell>
              <TableCell>{formatCurrency(centsToAmount(r.amountCents))}</TableCell>
              <TableCell>
                <Chip size="sm" variant="flat" color={r.printCount > 0 ? 'success' : 'warning'}>
                  {r.printCount === 0 ? 'Sin imprimir' : r.printCount === 1 ? 'Impreso' : `Impreso ${r.printCount} veces`}
                </Chip>
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  <Tooltip content={r.printCount > 0 ? 'Reimprimir' : 'Imprimir'} closeDelay={0}>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="light"
                      radius="full"
                      isLoading={busyId === r.id}
                      aria-label="Imprimir"
                      onPress={() => handlePrint(r)}
                    >
                      <Printer size={16} />
                    </Button>
                  </Tooltip>
                  <Tooltip content="Eliminar" color="danger" closeDelay={0}>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="light"
                      radius="full"
                      color="danger"
                      aria-label="Eliminar"
                      onPress={() => handleDelete(r)}
                    >
                      <Trash2 size={16} />
                    </Button>
                  </Tooltip>
                </div>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </div>
  )
}

import React, { useState } from 'react'
import Link from 'next/link'
import { Button, Textarea, useToast } from '@/admin-web-components'
import { useResolveProductReportMutation } from '@/api/deliveriesApi'
import type { ProductReportAdminDto } from '@/backend-admin-sdk'
import { useTranslation } from 'react-i18next'
import { useServerText } from '@/i18n/useServerText'
import { useFormat } from '@/i18n/useFormat'
import { shortId } from '@/utils/shortId'
import { adminLabel } from '@/utils/adminLabel'
import { CaseNote } from '@/components/CaseNote'

// The two kinds of report, in the order the Add form offers them. Their words are
// `productReports.kind.<KIND>` and the senders' `productReports.source.<SOURCE>` (src/i18n/resources).
export const KINDS = ['WRONG_ITEM', 'MISSING_ITEM'] as const

// One product report: what it is, who sent it, and a way to resolve it (spec 0032, AC-6, AC-7).
export function ProductReportRow({ report }: { report: ProductReportAdminDto }) {
  const { toast } = useToast()
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  // errorText: the server's refusal in the reader's language, or our own sentence when it gave none.
  const { errorText } = useServerText()
  // Dates in the reader's language, on Athens time.
  const f = useFormat()
  const [resolving, setResolving] = useState(false)
  const [resolution, setResolution] = useState('')
  // True once Cancel was pressed: Resolve then takes the keyboard's place back.
  const [cancelled, setCancelled] = useState(false)
  const [resolveReport, state] = useResolveProductReportMutation()

  // Row 402: a rider's or restaurant's own name stands alone; without one, their login. An admin's reads "Name (login)"
  // (row 268), since an admin picks that name freely. Empty when the server sent neither.
  const reporter =
    report.source === 'ADMIN'
      ? adminLabel(report.reporterName, report.reporterEmail)
      : report.reporterName || report.reporterEmail

  const save = async () => {
    try {
      await resolveReport({ id: report.id, resolution: resolution.trim() || undefined }).unwrap()
      setResolving(false)
    } catch (err: any) {
      toast({ title: errorText(err, t('productReports.row.resolveFailed')), variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-1 rounded-xl border bg-card p-4" data-testid="product-report-row">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-semibold">
          {t(`productReports.kind.${report.kind}`, { defaultValue: report.kind })}
          {report.itemName ? `: ${report.itemName}` : ''}
        </span>
        {/* Row 264: the order code (the id's last 6 characters, what riders and restaurants read), the full id
            in the title. */}
        <Link href={`/deliveries/${report.deliveryId}`} className="text-xs underline" title={report.deliveryId}>
          {t('productReports.row.delivery', { code: shortId(report.deliveryId) })}
        </Link>
        <span className="text-xs text-muted-foreground">{f.dateTime(report.createdAt)}</span>
      </div>
      <div className="text-xs">
        <span className="text-muted-foreground">{t('productReports.row.from')}</span>
        <span className="font-medium">
          {t(`productReports.source.${report.source}`, { defaultValue: report.source })}
          {reporter ? ` · ${reporter}` : ''}
        </span>
      </div>
      <CaseNote note={report.note} textErasedAt={report.textErasedAt} />
      {report.resolvedAt ? (
        <p className="text-xs text-muted-foreground">
          {t('productReports.row.resolved', { date: f.dateTime(report.resolvedAt) })}
          {report.resolution ? `: ${report.resolution}` : ''}
        </p>
      ) : resolving ? (
        <div className="space-y-2">
          <Textarea
            aria-label={t('productReports.row.resolution')}
            value={resolution}
            maxLength={500}
            onChange={(event) => setResolution(event.target.value)}
          />
          <div className="flex gap-2">
            <Button type="button" size="sm" className="max-md:min-h-12" disabled={state.isLoading} onClick={save}>
              {t('common.save')}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-md:min-h-12"
              disabled={state.isLoading}
              onClick={() => {
                setResolution('')
                setCancelled(true)
                setResolving(false)
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-md:min-h-12"
          autoFocus={cancelled}
          onClick={() => setResolving(true)}
        >
          {t('productReports.row.resolve')}
        </Button>
      )}
    </div>
  )
}

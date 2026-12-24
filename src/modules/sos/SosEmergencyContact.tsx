import { useTranslation } from 'react-i18next'

// Row 123: the rider's emergency contact on an open SOS, so dispatch knows who to call without leaving the alert. It comes
// with the SOS itself (spec 0108, AC-7), which the page asks for again every 10 s, and it is the contact as it is now.
export function SosEmergencyContact({ name, phone }: { name?: string | null; phone?: string | null }) {
  // useTranslation gives t, which looks a key up in the reader's language.
  const { t } = useTranslation()
  const who = name?.trim() || null
  const number = phone?.trim() || null
  return (
    <section aria-labelledby="sos-emergency-contact" className="mb-4 flex flex-col gap-2 rounded-xl border bg-card p-5">
      <h2 id="sos-emergency-contact" className="text-base font-semibold">
        {t('sos.contact.title')}
      </h2>
      <p className="text-sm">
        {who || number ? null : t('sos.contact.none')}
        {who ? <span className="font-medium">{who}</span> : null}
        {who && number ? ', ' : null}
        {number ? (
          // A `tel:` link: a click opens the computer's or phone's dialler with the number typed.
          <a className="font-medium underline" href={`tel:${number.replace(/\s+/g, '')}`}>
            {number}
          </a>
        ) : null}
      </p>
    </section>
  )
}

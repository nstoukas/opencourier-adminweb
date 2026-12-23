import React from 'react'

// A number the reader can press: the phone dials it. Spaces are left out of the link, never out of what is shown.
export function PhoneLink({ phone }: { phone: string }) {
  return (
    <a
      href={`tel:${phone.replace(/\s+/g, '')}`}
      className="rounded-sm underline underline-offset-2 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      {phone}
    </a>
  )
}

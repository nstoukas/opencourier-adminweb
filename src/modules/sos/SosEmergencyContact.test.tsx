import React from 'react'
import { render, screen } from '@testing-library/react'
import { SosEmergencyContact } from './SosEmergencyContact'

// Row 123: The admin SOS screen shows the rider's emergency contact so the admin knows who to call
// without leaving the alert. Since spec 0108 (AC-7) the name and phone come with the SOS itself, so this box asks the
// server for nothing; how it is refreshed is in SosEmergencyContact.hiddenTab.test.tsx.
describe('SosEmergencyContact (row 123)', () => {
  it("shows the rider's emergency contact name and phone with a tel: link (clause 1)", () => {
    render(<SosEmergencyContact name="Maria Papadopoulou" phone="+30 694 000 0000" />)

    expect(screen.getByRole('heading', { level: 2, name: 'Emergency contact' })).toBeInTheDocument()
    // The phone's spaces leave the href and stay in the visible text.
    expect(screen.getByRole('link', { name: '+30 694 000 0000' })).toHaveAttribute('href', 'tel:+306940000000')
    expect(screen.getByText('Maria Papadopoulou').closest('p')).toHaveTextContent('Maria Papadopoulou, +30 694 000 0000')
    expect(screen.queryByText('No emergency contact')).not.toBeInTheDocument()
  })

  it.each([
    ['null', null, null],
    ['left out', undefined, undefined],
    ['empty', '', ''],
    ['only spaces', '   ', '   '],
  ])('says "No emergency contact" when name and phone are %s (clause 2)', (_, name, phone) => {
    render(<SosEmergencyContact name={name} phone={phone} />)

    expect(screen.getByText('No emergency contact')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('shows a name alone without a comma or a link', () => {
    render(<SosEmergencyContact name="Giannis Antetokounmpo" phone={null} />)

    expect(screen.getByText('Giannis Antetokounmpo')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText(/,/)).not.toBeInTheDocument()
    expect(screen.queryByText('No emergency contact')).not.toBeInTheDocument()
  })

  it('shows a phone alone without a leading comma', () => {
    render(<SosEmergencyContact name={null} phone="+30 691 234 5678" />)

    expect(screen.getByRole('link', { name: '+30 691 234 5678' })).toHaveAttribute('href', 'tel:+306912345678')
    expect(screen.queryByText(/,/)).not.toBeInTheDocument()
    expect(screen.queryByText('No emergency contact')).not.toBeInTheDocument()
  })

  it('trims spaces around the name and the phone', () => {
    render(<SosEmergencyContact name="  Kostas Papanikolaou  " phone="  +30 697 123 4567  " />)

    expect(screen.getByText('Kostas Papanikolaou')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '+30 697 123 4567' })).toHaveAttribute('href', 'tel:+306971234567')
  })
})

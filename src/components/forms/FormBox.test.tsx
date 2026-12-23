// Specs 0104 and 0105 (AC-4): the box with its label and, under it, what is wrong or a hint.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { FormBox } from './FormBox'

const show = (props: Partial<React.ComponentProps<typeof FormBox>> = {}) =>
  render(<FormBox id="shop" label="Name" value="Nosh" onChange={jest.fn()} {...props} />)
const box = () => screen.getByLabelText('Name') as HTMLInputElement
const describedBy = () => document.getElementById(box().getAttribute('aria-describedby') ?? '')?.textContent

describe('FormBox (spec 0105, AC-4)', () => {
  it('is found by its label, holds the value and hands back what is typed', () => {
    const onChange = jest.fn()
    show({ onChange })

    expect(box()).toHaveValue('Nosh')
    fireEvent.change(box(), { target: { value: 'Nosh 2' } })
    expect(onChange).toHaveBeenCalledWith('Nosh 2')
    expect(box()).not.toHaveAttribute('aria-describedby')
    expect(box()).not.toHaveAttribute('aria-invalid')
  })

  it('ties its hint to the box', () => {
    show({ hint: 'As on the sign' })

    expect(describedBy()).toBe('As on the sign')
    expect(box()).not.toHaveAttribute('aria-invalid')
  })

  it('says the problem under the box in place of the hint, and marks the box wrong', () => {
    show({ hint: 'As on the sign', problem: 'A name is needed' })

    expect(describedBy()).toBe('A name is needed')
    expect(box()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.queryByText('As on the sign')).not.toBeInTheDocument()
    expect(box().compareDocumentPosition(screen.getByText('A name is needed')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('passes the rest on to the input and is 48 px on a phone (AC-17)', () => {
    show({ readOnly: true, type: 'tel' })

    expect(box()).toHaveAttribute('readonly')
    expect(box()).toHaveAttribute('type', 'tel')
    expect(box().className).toContain('max-md:min-h-12')
  })
})

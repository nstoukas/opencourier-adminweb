import React from 'react'
import { render, screen } from '@testing-library/react'
import { Field, FieldGroup, FieldLabel, FieldError } from './Field'

describe('Field atom (row 86, updated for row 308 design foundation)', () => {
  it('renders FieldGroup as a vertical stack of fields separated by 28px (gap-7)', () => {
    const { container } = render(
      <FieldGroup className="custom-group">
        <div>Field 1</div>
        <div>Field 2</div>
      </FieldGroup>
    )

    const group = container.querySelector('[data-slot="field-group"]')
    expect(group).toBeInTheDocument()
    expect(group?.className).toContain('flex')
    expect(group?.className).toContain('flex-col')
    expect(group?.className).toContain('gap-7')
    expect(group?.className).not.toContain('gap-6')
    expect(group?.className).toContain('custom-group')
  })

  it('renders Field with role="group", data-slot="field", and 12px gap (gap-3)', () => {
    render(
      <Field className="custom-field">
        <span>Content</span>
      </Field>
    )

    const field = screen.getByRole('group')
    expect(field).toBeInTheDocument()
    expect(field).toHaveAttribute('data-slot', 'field')
    expect(field.className).toContain('flex')
    expect(field.className).toContain('flex-col')
    expect(field.className).toContain('gap-3')
    expect(field.className).not.toContain('gap-2')
    expect(field.className).toContain('custom-field')
  })

  it('renders FieldLabel with data-slot="field-label" and leading-snug', () => {
    render(
      <Field>
        <FieldLabel htmlFor="test-input">Test Label</FieldLabel>
        <input id="test-input" />
      </Field>
    )

    const label = screen.getByText('Test Label')
    expect(label).toBeInTheDocument()
    expect(label).toHaveAttribute('data-slot', 'field-label')
    expect(label.className).toContain('leading-snug')
    expect(label).toHaveAttribute('for', 'test-input')
  })

  it('renders FieldError with data-slot="field-error" and no role="alert" (row 87 review)', () => {
    render(<FieldError>Error message</FieldError>)
    const error = screen.getByText('Error message')
    expect(error).toBeInTheDocument()
    expect(error).toHaveAttribute('data-slot', 'field-error')
    expect(error).not.toHaveAttribute('role', 'alert')
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

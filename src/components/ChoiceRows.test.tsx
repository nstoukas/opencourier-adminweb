// Spec 0104 (AC-21): a few choices as rows in one frame, the whole row pressed.
import React, { useState } from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { ChoiceRows } from './ChoiceRows'

type Fruit = 'APPLE' | 'PEAR'
const OPTIONS: { value: Fruit; label: string }[] = [
  { value: 'APPLE', label: 'An apple' },
  { value: 'PEAR', label: 'A pear' },
]

function present<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('expected a value')
  return value
}

// The rows are controlled, so the test holds the value as a dialog would.
function Held({ onChange, ...props }: { onChange: (value: Fruit) => void; problem?: string; disabled?: boolean }) {
  const [value, setValue] = useState<Fruit | ''>('')
  return (
    <ChoiceRows
      id="fruit"
      label="Which fruit"
      options={OPTIONS}
      value={value}
      onChange={(next) => {
        onChange(next)
        setValue(next)
      }}
      {...props}
    />
  )
}

const group = () => screen.getByRole('radiogroup', { name: 'Which fruit' })
const radio = (name: string) => screen.getByRole('radio', { name })
// The row around one choice: the label that holds its words.
const rowOf = (name: string) => present(screen.getByText(name).closest('label'))

describe('ChoiceRows (spec 0104, AC-21)', () => {
  it('lists every choice in order inside one named group, with none chosen', () => {
    render(<Held onChange={jest.fn()} />)

    const radios = within(group()).getAllByRole('radio')
    expect(radios).toHaveLength(2)
    expect(radios[0]).toBe(radio('An apple'))
    expect(radios[1]).toBe(radio('A pear'))
    radios.forEach((one) => expect(one).not.toBeChecked())
  })

  it('takes a press anywhere on the row, its words too', () => {
    const onChange = jest.fn()
    render(<Held onChange={onChange} />)

    fireEvent.click(screen.getByText('A pear'))
    expect(onChange).toHaveBeenLastCalledWith('PEAR')
    expect(radio('A pear')).toBeChecked()

    fireEvent.click(rowOf('An apple'))
    expect(onChange).toHaveBeenLastCalledWith('APPLE')
    expect(radio('An apple')).toBeChecked()
    expect(radio('A pear')).not.toBeChecked()
  })

  // jsdom draws nothing, so the height and the frame are read from the classes. The browser check measures them.
  it('makes each row at least 48 px high, inside one frame', () => {
    render(<Held onChange={jest.fn()} />)

    for (const { label } of OPTIONS) {
      expect(rowOf(label)).toHaveClass('min-h-12')
      expect(rowOf(label).parentElement).toBe(group())
    }
    expect(group()).toHaveClass('border')
  })

  it('says a problem under the rows, in words tied to the group', () => {
    render(<Held onChange={jest.fn()} problem="Choose a fruit." />)

    expect(group()).toHaveAttribute('aria-invalid', 'true')
    expect(group()).toHaveAccessibleDescription('Choose a fruit.')
    expect(group().compareDocumentPosition(screen.getByText('Choose a fruit.'))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('has no invalid mark and no description without a problem', () => {
    render(<Held onChange={jest.fn()} />)

    expect(group()).not.toHaveAttribute('aria-invalid')
    expect(group()).not.toHaveAttribute('aria-describedby')
  })

  it('changes nothing while disabled', () => {
    const onChange = jest.fn()
    render(<Held onChange={onChange} disabled />)

    fireEvent.click(screen.getByText('A pear'))

    expect(onChange).not.toHaveBeenCalled()
    expect(radio('A pear')).not.toBeChecked()
    expect(radio('A pear')).toBeDisabled()
  })
})

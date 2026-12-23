import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PublicPageEditor } from './PublicPageEditor'

// react-markdown is an ES module Jest cannot read; the preview's markdown is not what these tests are about.
jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: string }) => <div>{children}</div>,
}))

// Spec 0102 (AC-13): the editor keeps its own Save and Cancel, and Cancel asks before typed text is thrown away.
describe('PublicPageEditor (spec 0102, AC-13)', () => {
  const onCancel = jest.fn()
  const onSave = jest.fn()

  // The page's part: it holds the text and says whether it differs from the saved one.
  function Editor() {
    const [value, setValue] = useState('Wear a helmet.')
    return (
      <PublicPageEditor
        title="Courier rules"
        value={value}
        dirty={value !== 'Wear a helmet.'}
        placeholder="Write the rules"
        isSaving={false}
        onChange={setValue}
        onSave={onSave}
        onCancel={onCancel}
      />
    )
  }

  const textbox = () => screen.getByRole('textbox', { name: 'Content (Markdown)' }) as HTMLTextAreaElement
  const cancel = () => screen.getByRole('button', { name: 'Cancel' })
  const type = (text: string) => fireEvent.change(textbox(), { target: { value: text } })

  beforeEach(() => jest.clearAllMocks())

  it('Cancel with the saved text leaves at once, asking nothing', () => {
    render(<Editor />)
    fireEvent.click(cancel())
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('Cancel with text typed back to the saved one asks nothing either', () => {
    render(<Editor />)
    type('Changed')
    type('Wear a helmet.')
    fireEvent.click(cancel())
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('Cancel with changed text asks "Leave without saving?" and drops nothing yet', () => {
    render(<Editor />)
    type('Changed')
    fireEvent.click(cancel())

    const dialog = screen.getByRole('alertdialog', { name: 'Leave without saving?' })
    expect(dialog).toHaveTextContent('What you typed on this page is lost.')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('Keep editing closes the question, keeps the text and puts the keyboard back on Cancel', async () => {
    render(<Editor />)
    type('Changed')
    const button = cancel()
    button.focus()
    fireEvent.click(button)

    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(button))
    expect(textbox().value).toBe('Changed')
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('"Leave without saving" leaves, and saves nothing', () => {
    render(<Editor />)
    type('Changed')
    fireEvent.click(cancel())
    fireEvent.click(screen.getByRole('button', { name: 'Leave without saving' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('Save is its own, and asks nothing', () => {
    render(<Editor />)
    type('Changed')
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })
})

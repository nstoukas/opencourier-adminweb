import { fireEvent, render, screen } from '@testing-library/react'
import { ReassignmentPayoutPolicyEditor } from './ReassignmentPayoutPolicyEditor'

describe('ReassignmentPayoutPolicyEditor component', () => {
  const initialPolicies = {
    FULL_COMPENSATION: 100,
    HALF_COMPENSATION: 50,
  }
  const defaultPolicy = 'FULL_COMPENSATION'

  it('renders initial policies in inputs with default policy radio checked', () => {
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={jest.fn()}
      />
    )

    // Policy names should appear in text inputs
    expect(screen.getByDisplayValue('FULL_COMPENSATION')).toBeInTheDocument()
    expect(screen.getByDisplayValue('HALF_COMPENSATION')).toBeInTheDocument()

    // Radio inputs exist for default selection
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios).toHaveLength(2)
    // The first row (FULL_COMPENSATION) should be checked as default
    expect(radios[0]?.checked).toBe(true)
    expect(radios[1]?.checked).toBe(false)
  })

  it('calls onSave with initial policies and default when saved unchanged', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).toHaveBeenCalledTimes(1)
    expect(onSaveMock).toHaveBeenCalledWith(
      { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
      'FULL_COMPENSATION'
    )
  })

  it('calls onSave with updated percentage when percentage input is edited', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    const halfPercentInput = screen.getByDisplayValue('50')
    fireEvent.change(halfPercentInput, { target: { value: '60' } })

    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).toHaveBeenCalledTimes(1)
    expect(onSaveMock).toHaveBeenCalledWith(
      { FULL_COMPENSATION: 100, HALF_COMPENSATION: 60 },
      'FULL_COMPENSATION'
    )
  })

  it('adds an empty row on "Add policy" click and prevents save until name is filled', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /add policy/i }))

    // Save should now be blocked because the new row has an empty policy name
    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).not.toHaveBeenCalled()
    expect(screen.getByText(/Row 3: policy name is required\./i)).toBeInTheDocument()
  })

  it('shows error and blocks onSave when percentage is cleared', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    const fullPercentInput = screen.getByDisplayValue('100')
    fireEvent.change(fullPercentInput, { target: { value: '' } })

    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).not.toHaveBeenCalled()
    expect(screen.getByText(/Row 1: percentage is required\./i)).toBeInTheDocument()
  })

  it('updates default policy selection when a different radio is selected', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    const radios = screen.getAllByRole('radio')
    // Click the second radio (HALF_COMPENSATION)
    const secondRadio = radios[1]
    expect(secondRadio).toBeDefined()
    if (secondRadio) {
      fireEvent.click(secondRadio)
    }

    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).toHaveBeenCalledTimes(1)
    expect(onSaveMock).toHaveBeenCalledWith(
      { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
      'HALF_COMPENSATION'
    )
  })

  it('re-assigns default policy to remaining row when current default row is removed', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    // Remove the first row (FULL_COMPENSATION), which is currently the default
    const removeButtons = screen.getAllByRole('button', { name: /remove/i })
    const firstRemoveButton = removeButtons[0]
    expect(firstRemoveButton).toBeDefined()
    if (firstRemoveButton) {
      fireEvent.click(firstRemoveButton)
    }

    // Save should succeed with HALF_COMPENSATION as default
    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).toHaveBeenCalledTimes(1)
    expect(onSaveMock).toHaveBeenCalledWith(
      { HALF_COMPENSATION: 50 },
      'HALF_COMPENSATION'
    )
  })

  it('shows error and blocks onSave when all rows are removed', () => {
    const onSaveMock = jest.fn()
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={onSaveMock}
      />
    )

    const removeButtons = screen.getAllByRole('button', { name: /remove/i })
    const firstRemoveButton = removeButtons[0]
    expect(firstRemoveButton).toBeDefined()
    if (firstRemoveButton) {
      fireEvent.click(firstRemoveButton)
    }

    const remainingRemoveButtons = screen.getAllByRole('button', { name: /remove/i })
    const nextRemoveButton = remainingRemoveButtons[0]
    expect(nextRemoveButton).toBeDefined()
    if (nextRemoveButton) {
      fireEvent.click(nextRemoveButton)
    }

    fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    expect(onSaveMock).not.toHaveBeenCalled()
    expect(screen.getByText(/Add at least one payout policy/i)).toBeInTheDocument()
  })

  it('disables save button and displays "Saving…" text when isSaving prop is true', () => {
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={true}
        onSave={jest.fn()}
      />
    )

    const saveButton = screen.getByRole('button', { name: /saving…/i })
    expect(saveButton).toBeDisabled()
  })

  it('resynchronizes local form state when policies prop changes', () => {
    const { rerender } = render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={jest.fn()}
      />
    )

    // Make an unsaved edit
    const fullPercentInput = screen.getByDisplayValue('100')
    fireEvent.change(fullPercentInput, { target: { value: '99' } })

    // Rerender with new policies prop from server
    const newPolicies = {
      NEW_CUSTOM_POLICY: 75,
    }
    rerender(
      <ReassignmentPayoutPolicyEditor
        policies={newPolicies}
        defaultPolicy="NEW_CUSTOM_POLICY"
        isSaving={false}
        onSave={jest.fn()}
      />
    )

    // Unsaved edits discarded; new policy name and value displayed
    expect(screen.queryByDisplayValue('FULL_COMPENSATION')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('NEW_CUSTOM_POLICY')).toBeInTheDocument()
    expect(screen.getByDisplayValue('75')).toBeInTheDocument()
  })

  it('renders explanatory notes including non-retroactive policy sentence', () => {
    render(
      <ReassignmentPayoutPolicyEditor
        policies={initialPolicies}
        defaultPolicy={defaultPolicy}
        isSaving={false}
        onSave={jest.fn()}
      />
    )

    expect(
      screen.getByText(/How much of a dropped rider's piece-rate they keep/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Renaming or removing a policy does not change past reassignments/i)
    ).toBeInTheDocument()
  })

  describe('Stored policy name preview hint (AC-3)', () => {
    it('shows "Will be saved as <STORED_NAME>" hint when typed policy name differs from stored normalized key', () => {
      render(
        <ReassignmentPayoutPolicyEditor
          policies={{ 'half comp': 50 }}
          defaultPolicy="half comp"
          isSaving={false}
          onSave={jest.fn()}
        />
      )

      expect(screen.getByText(/Will be saved as/i)).toBeInTheDocument()
      expect(screen.getByText('HALF_COMP')).toBeInTheDocument()
    })

    it('does not show stored name hint when typed policy name already equals stored key or is empty', () => {
      render(
        <ReassignmentPayoutPolicyEditor
          policies={{ FULL_COMPENSATION: 100 }}
          defaultPolicy="FULL_COMPENSATION"
          isSaving={false}
          onSave={jest.fn()}
        />
      )

      expect(screen.queryByText(/Will be saved as/i)).toBeNull()
    })

    it('typing in policy name input alone never calls onSave', () => {
      const onSaveMock = jest.fn()
      render(
        <ReassignmentPayoutPolicyEditor
          policies={initialPolicies}
          defaultPolicy={defaultPolicy}
          isSaving={false}
          onSave={onSaveMock}
        />
      )

      const fullKeyInput = screen.getByDisplayValue('FULL_COMPENSATION')
      fireEvent.change(fullKeyInput, { target: { value: 'NEW_KEY_NAME' } })

      expect(onSaveMock).not.toHaveBeenCalled()
    })
  })
})

// Spec 0102 (AC-6): the editor keeps its own rows, says when they differ from the saved ones, and can drop them.
describe('unsaved rows (spec 0102, AC-6)', () => {
  const policies = { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 }

  function renderEditor(props: { onDirtyChange?: (dirty: boolean) => void; isSaving?: boolean } = {}) {
    const onDirtyChange = props.onDirtyChange ?? jest.fn()
    const editor = (saved: Record<string, number>) => (
      <ReassignmentPayoutPolicyEditor
        policies={saved}
        defaultPolicy="FULL_COMPENSATION"
        isSaving={props.isSaving ?? false}
        onSave={jest.fn()}
        onDirtyChange={onDirtyChange}
      />
    )
    const view = render(editor(policies))
    return { onDirtyChange, saved: (next: Record<string, number>) => view.rerender(editor(next)) }
  }
  const half = () => screen.getByDisplayValue(/^(50|60)$/)
  const discard = () => screen.queryByRole('button', { name: 'Discard' })
  const sentence = () => screen.queryByText('Unsaved changes to the policies')

  it('says nothing and offers no Discard while the rows are the saved ones', () => {
    const { onDirtyChange } = renderEditor()
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(onDirtyChange).not.toHaveBeenCalledWith(true)
    expect(discard()).toBeNull()
    expect(sentence()).toBeNull()
  })

  it('tells the page, says so beside its own Save, and takes it back when the value is typed back', () => {
    const { onDirtyChange } = renderEditor()
    fireEvent.change(half(), { target: { value: '60' } })
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    expect(sentence()).toBeInTheDocument()
    expect(discard()).toBeInTheDocument()

    fireEvent.change(half(), { target: { value: '50' } })
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(sentence()).toBeNull()
  })

  it.each([
    ['another default', () => fireEvent.click(screen.getAllByRole('radio')[1] as HTMLElement)],
    ['an added row', () => fireEvent.click(screen.getByRole('button', { name: 'Add policy' }))],
    ['a removed row', () => fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1] as HTMLElement)],
  ])('counts %s as unsaved', (_what, change) => {
    const { onDirtyChange } = renderEditor()
    change()
    expect(onDirtyChange).toHaveBeenLastCalledWith(true)
    expect(sentence()).toBeInTheDocument()
  })

  it('Discard brings the saved rows back and takes the errors with it', () => {
    const { onDirtyChange } = renderEditor()
    fireEvent.change(half(), { target: { value: '60' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add policy' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save payout policies' }))
    expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0)

    fireEvent.click(discard() as HTMLElement)

    expect(screen.getByDisplayValue('50')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('60')).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(discard()).toBeNull()
  })

  it('is clean again once the saved policies arrive equal to the rows', () => {
    const { onDirtyChange, saved } = renderEditor()
    fireEvent.change(half(), { target: { value: '60' } })
    saved({ FULL_COMPENSATION: 100, HALF_COMPENSATION: 60 })
    expect(onDirtyChange).toHaveBeenLastCalledWith(false)
    expect(sentence()).toBeNull()
  })

  it('cannot be discarded while its own save runs', () => {
    renderEditor({ isSaving: true })
    fireEvent.change(half(), { target: { value: '60' } })
    expect(discard()).toBeDisabled()
  })
})

// Row 392: the pressed Remove leaves with its row, so the keyboard moves to Add policy.
describe('where the focus goes when a policy row is removed (row 392)', () => {
  const three = { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50, NONE: 0 }

  it.each([
    ['the first', three, 0],
    ['a middle one', three, 1],
    ['the last', three, 2],
    ['the only one', { FULL_COMPENSATION: 100 }, 0],
  ])('removing %s: Add policy has the focus', (_which, policies, index) => {
    render(
      <ReassignmentPayoutPolicyEditor
        policies={policies}
        defaultPolicy="FULL_COMPENSATION"
        isSaving={false}
        onSave={jest.fn()}
      />
    )
    const remove = screen.getAllByRole('button', { name: 'Remove' })[index] as HTMLElement
    remove.focus()
    fireEvent.click(remove)

    expect(remove.isConnected).toBe(false)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /add policy/i }))
    const radios = screen.queryAllByRole('radio') as HTMLInputElement[]
    expect(radios).toHaveLength(Object.keys(policies).length - 1)
    // The default stays on the first row: still the old one, or the first that remains.
    if (radios.length > 0) expect(radios[0]?.checked).toBe(true)
  })
})

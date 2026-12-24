import { fireEvent, render, screen } from '@testing-library/react'
import { ReassignmentPayoutPolicyEditor } from './ReassignmentPayoutPolicyEditor'

// The built in words the name boxes start with when no name is saved yet (row 390).
const BOTH_NAMES = {
  FULL_COMPENSATION: { el: 'Πλήρης αποζημίωση', en: 'Full compensation' },
  HALF_COMPENSATION: { el: 'Μισή αποζημίωση', en: 'Half compensation' },
}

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

    // Policy names should appear in text inputs, in both languages
    for (const name of ['Πλήρης αποζημίωση', 'Full compensation', 'Μισή αποζημίωση', 'Half compensation']) {
      expect(screen.getByDisplayValue(name)).toBeInTheDocument()
    }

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
      'FULL_COMPENSATION',
      BOTH_NAMES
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
      'FULL_COMPENSATION',
      BOTH_NAMES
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
    expect(screen.getByText(/Row 3: a name in Greek and in English is required\./i)).toBeInTheDocument()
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
      'HALF_COMPENSATION',
      BOTH_NAMES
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
      'HALF_COMPENSATION',
      { HALF_COMPENSATION: BOTH_NAMES.HALF_COMPENSATION }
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
        names={{ NEW_CUSTOM_POLICY: { el: 'Νέα', en: 'Brand new' } }}
        defaultPolicy="NEW_CUSTOM_POLICY"
        isSaving={false}
        onSave={jest.fn()}
      />
    )

    // Unsaved edits discarded; new policy name and value displayed
    expect(screen.queryByDisplayValue('Full compensation')).not.toBeInTheDocument()
    expect(screen.getByDisplayValue('Brand new')).toBeInTheDocument()
    expect(screen.getByDisplayValue('Νέα')).toBeInTheDocument()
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
      screen.getByText(/A new name shows everywhere, past deliveries included/i)
    ).toBeInTheDocument()
  })

  // Row 390: the co-op names a policy, the page makes its code.
  describe('names and codes (row 390)', () => {
    const nameBoxes = (label: 'Name in Greek' | 'Name in English') =>
      screen.getAllByRole('textbox', { name: label }) as HTMLInputElement[]
    const type = (box: HTMLInputElement | undefined, value: string) =>
      fireEvent.change(box as HTMLInputElement, { target: { value } })
    const save = () => fireEvent.click(screen.getByRole('button', { name: /save payout policies/i }))

    function renderSaved(
      policies: Record<string, number>,
      names: Record<string, { el: string; en: string }> = {},
      onSave = jest.fn(),
    ) {
      render(
        <ReassignmentPayoutPolicyEditor
          policies={policies}
          names={names}
          defaultPolicy={Object.keys(policies)[0]}
          isSaving={false}
          onSave={onSave}
        />
      )
      return onSave
    }

    const addPolicy = (el: string, en: string, percent: string) => {
      fireEvent.click(screen.getByRole('button', { name: /add policy/i }))
      type(nameBoxes('Name in Greek').at(-1), el)
      type(nameBoxes('Name in English').at(-1), en)
      fireEvent.change(screen.getAllByPlaceholderText('0').at(-1) as HTMLElement, { target: { value: percent } })
    }

    it('gives two boxes per row, Greek first, with placeholders and a limit of 60', () => {
      renderSaved({ FULL_COMPENSATION: 100 })
      const boxes = screen.getAllByRole('textbox') as HTMLInputElement[]
      expect(boxes.map((box) => [box.getAttribute('aria-label'), box.placeholder, box.maxLength])).toEqual([
        ['Name in Greek', 'Name in Greek', 60],
        ['Name in English', 'Name in English', 60],
      ])
    })

    it('adds "Βροχή" / "Rain" under the code RAIN, sending all the names', () => {
      const onSave = renderSaved({ FULL_COMPENSATION: 100 })
      addPolicy('Βροχή', 'Rain', '80')
      save()
      expect(onSave).toHaveBeenCalledWith({ FULL_COMPENSATION: 100, RAIN: 80 }, 'FULL_COMPENSATION', {
        FULL_COMPENSATION: BOTH_NAMES.FULL_COMPENSATION,
        RAIN: { el: 'Βροχή', en: 'Rain' },
      })
    })

    it('never gives a new policy the code of a removed one that has a stored name', () => {
      // RAIN is off the menu, and past deliveries still name it.
      const onSave = renderSaved(
        { FULL_COMPENSATION: 100 },
        { RAIN: { el: 'Παλιά βροχή', en: 'Old rain' } },
      )
      addPolicy('Βροχή', 'Rain', '80')
      save()
      expect(onSave.mock.calls[0][0]).toEqual({ FULL_COMPENSATION: 100, RAIN_2: 80 })
      expect(onSave.mock.calls[0][2]).not.toHaveProperty('RAIN')
    })

    it('never gives a new policy the code of a row removed just now', () => {
      const onSave = renderSaved({ FULL_COMPENSATION: 100, RAIN: 80 })
      fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[1] as HTMLElement)
      addPolicy('Βροχή', 'Rain', '70')
      save()
      expect(onSave.mock.calls[0][0]).toEqual({ FULL_COMPENSATION: 100, RAIN_2: 70 })
    })

    it('sends the same code when a policy is renamed', () => {
      const onSave = renderSaved({ RAIN: 80 }, { RAIN: { el: 'Βροχή', en: 'Rain' } })
      type(nameBoxes('Name in Greek')[0], 'Καταιγίδα')
      type(nameBoxes('Name in English')[0], 'Storm')
      save()
      expect(onSave).toHaveBeenCalledWith({ RAIN: 80 }, 'RAIN', { RAIN: { el: 'Καταιγίδα', en: 'Storm' } })
    })

    it('blocks Save until the Greek name of a policy that only has a code is written', () => {
      const onSave = renderSaved({ QUARTER_COMPENSATION: 25 })
      save()
      expect(onSave).not.toHaveBeenCalled()
      expect(screen.getByText('Row 1: a name in Greek and in English is required.')).toBeInTheDocument()

      type(nameBoxes('Name in Greek')[0], 'Ενός τετάρτου')
      save()
      expect(onSave).toHaveBeenCalledWith({ QUARTER_COMPENSATION: 25 }, 'QUARTER_COMPENSATION', {
        QUARTER_COMPENSATION: { el: 'Ενός τετάρτου', en: 'Quarter compensation' },
      })
    })

    it('shows no code and never says what it "will be saved as"', () => {
      renderSaved({ QUARTER_COMPENSATION: 25, STORM_RULE: 80 })
      fireEvent.click(screen.getByRole('button', { name: /add policy/i }))
      type(nameBoxes('Name in English').at(-1), 'half comp')
      for (const box of screen.getAllByRole('textbox') as HTMLInputElement[]) {
        expect(box.value).not.toMatch(/[A-Z]{2,}|_/)
      }
      expect(document.body.textContent).not.toMatch(/will be saved as|HALF_COMP|QUARTER_COMPENSATION|STORM_RULE/i)
    })

    it('typing a name alone never calls onSave', () => {
      const onSave = renderSaved({ FULL_COMPENSATION: 100 })
      type(nameBoxes('Name in English')[0], 'New name')
      expect(onSave).not.toHaveBeenCalled()
    })

    it.each(['Name in Greek', 'Name in English'] as const)(
      'a change to the %s marks the section unsaved, and Discard restores both names',
      (label) => {
        renderSaved({ RAIN: 80 }, { RAIN: { el: 'Βροχή', en: 'Rain' } })
        expect(screen.queryByText('Unsaved changes to the policies')).toBeNull()

        type(nameBoxes(label)[0], 'Other')
        expect(screen.getByText('Unsaved changes to the policies')).toBeInTheDocument()

        fireEvent.click(screen.getByRole('button', { name: 'Discard' }))
        expect(nameBoxes('Name in Greek')[0]?.value).toBe('Βροχή')
        expect(nameBoxes('Name in English')[0]?.value).toBe('Rain')
        expect(screen.queryByText('Unsaved changes to the policies')).toBeNull()
      }
    )

    it('labels the default radio with the name in the reader language', () => {
      renderSaved({ RAIN: 80 }, { RAIN: { el: 'Βροχή', en: 'Rain' } })
      expect(screen.getByRole('radio', { name: 'Make Rain the default' })).toBeInTheDocument()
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

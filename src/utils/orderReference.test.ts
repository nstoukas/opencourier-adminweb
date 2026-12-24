import { orderName, shownReference } from './orderReference'

// Row 397: a split order's legs share "typed#quoteId"; a portal order with no number of its own stores the quote id.
const ID = 'cmy18abcdefghijklmnopqrst' // 25 characters: "c" and 24 more
const LEG_1 = 'clegaaaaaaaaaaaaaaanxykvk'
const LEG_2 = 'clegbbbbbbbbbbbbbbbq2w3er'

describe('shownReference', () => {
  it.each([
    [`T358-B#${ID}`, 'T358-B'],
    [`A#12#${ID}`, 'A#12'],
    [ID, null],
    [null, null],
    [undefined, null],
    ['   ', null],
  ])('%s gives %s', (stored, shown) => {
    expect(shownReference(stored)).toBe(shown)
  })

  it.each(['A#12', 'ORD-1', ID.slice(0, 24), `${ID}u`, ID.toUpperCase(), `#${ID}`])('%s is shown as typed', (typed) => {
    expect(shownReference(typed)).toBe(typed)
  })
})

describe('orderName', () => {
  it.each([
    ['ORD-1', LEG_1, 'ORD-1'],
    [`T358-B#${ID}`, LEG_1, 'T358-B · nxykvk'],
    [ID, LEG_1, 'nxykvk'],
    [null, LEG_1, 'nxykvk'],
    [ID, null, ''],
    [null, null, ''],
  ])('%s of %s is "%s"', (reference, deliveryId, name) => {
    expect(orderName(reference, deliveryId)).toBe(name)
  })

  it('tells two legs of one split apart', () => {
    expect(orderName(`T358-B#${ID}`, LEG_1)).not.toBe(orderName(`T358-B#${ID}`, LEG_2))
  })
})

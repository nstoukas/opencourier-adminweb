import type { EventMessageParams, EventPart } from '@/shared-types/event-messages'
import { adminIdsIn, namedEventParams, type EventNames } from './eventPeople'

// Row 255 (Done when: "people named"): a timeline line names riders, the restaurant and admins, and words a pay
// policy, instead of showing the ids and codes the record keeps. An id nobody can name stays as stored.
const RIDERS: Record<string, string> = { 'c-ana': 'Ana Papadopoulou', 'c-nikos': 'Nikos Georgiou' }
const names: EventNames = {
  rider: (id) => RIDERS[id] ?? null,
  restaurant: (id) => (id === 'p-1' ? 'Souvlaki Bar' : null),
  admin: (id) => (id === 'adm-1' ? 'dispatch@coop.gr' : null),
  policy: (name) => (name === 'FULL_COMPENSATION' ? 'Full compensation' : `worded ${name}`),
}

describe('namedEventParams (row 255: people named in timeline lines)', () => {
  it('names a rider in courierId, droppedCourierId and newCourierId', () => {
    const out = namedEventParams({ courierId: 'c-ana', droppedCourierId: 'c-ana', newCourierId: 'c-nikos' }, names)
    expect(out).toEqual({
      courierId: 'Ana Papadopoulou',
      droppedCourierId: 'Ana Papadopoulou',
      newCourierId: 'Nikos Georgiou',
    })
  })

  it('names the restaurant in partnerId and an admin in adminId', () => {
    expect(namedEventParams({ partnerId: 'p-1', adminId: 'adm-1' }, names)).toEqual({
      partnerId: 'Souvlaki Bar',
      adminId: 'dispatch@coop.gr',
    })
  })

  it('words a pay policy', () => {
    expect(namedEventParams({ policy: 'FULL_COMPENSATION' }, names)).toEqual({ policy: 'Full compensation' })
  })

  it('keeps an id nobody can name as it was stored', () => {
    const out = namedEventParams({ courierId: 'c-unknown', partnerId: 'p-other', adminId: 'adm-other' }, names)
    expect(out).toEqual({ courierId: 'c-unknown', partnerId: 'p-other', adminId: 'adm-other' })
  })

  it('leaves every other param alone, even one holding a known id', () => {
    const params: EventMessageParams = { splitId: 'c-ana', amount: 350, currency: 'EUR', note: 'adm-1', flag: true, none: null }
    expect(namedEventParams(params, names)).toEqual(params)
  })

  it('names a rider inside a part (an offer moved by an admin)', () => {
    const part: EventPart = { part: 'OFFER_MOVED_BY_ADMIN', params: { courierId: 'c-nikos' } }
    expect(namedEventParams({ courierId: 'c-ana', extras: part }, names)).toEqual({
      courierId: 'Ana Papadopoulou',
      extras: { part: 'OFFER_MOVED_BY_ADMIN', params: { courierId: 'Nikos Georgiou' } },
    })
  })

  it('names people inside every part of a list of parts', () => {
    const parts: EventPart[] = [
      { part: 'OFFER_MOVED_BY_ADMIN', params: { courierId: 'c-ana' } },
      { part: 'BOX', params: { size: 'SMALL', adminId: 'adm-1' } },
    ]
    expect(namedEventParams({ extras: parts }, names)).toEqual({
      extras: [
        { part: 'OFFER_MOVED_BY_ADMIN', params: { courierId: 'Ana Papadopoulou' } },
        { part: 'BOX', params: { size: 'SMALL', adminId: 'dispatch@coop.gr' } },
      ],
    })
  })

  it('does not change the stored params (the record stays as written)', () => {
    const params: EventMessageParams = { courierId: 'c-ana', extras: [{ part: 'OFFER_MOVED_BY_ADMIN', params: { courierId: 'c-nikos' } }] }
    const copy = JSON.parse(JSON.stringify(params))
    namedEventParams(params, names)
    expect(params).toEqual(copy)
  })
})

describe('adminIdsIn (row 255: the admins a line names, to ask for their labels)', () => {
  it('finds adminId at the top level', () => {
    expect(adminIdsIn({ adminId: 'adm-1', splitId: 's-1' })).toEqual(['adm-1'])
  })

  it('finds adminId inside a part and inside a list of parts', () => {
    const params: EventMessageParams = {
      one: { part: 'BOX', params: { adminId: 'adm-2' } },
      many: [
        { part: 'BOX', params: { adminId: 'adm-3' } },
        { part: 'BOX', params: { size: 'SMALL' } },
      ],
    }
    expect(adminIdsIn(params).sort()).toEqual(['adm-2', 'adm-3'])
  })

  it('finds nothing in empty or absent params, and ignores ids under other names', () => {
    expect(adminIdsIn(null)).toEqual([])
    expect(adminIdsIn(undefined)).toEqual([])
    expect(adminIdsIn({ courierId: 'adm-1', admin: 'dispatch@coop.gr' })).toEqual([])
  })
})

// Row 397: an order's id in a sentence is its short code.
describe('namedEventParams shortens order ids (row 397)', () => {
  const ID = 'clegaaaaaaaaaaaaaaanxykvk'
  const OTHER = 'clegbbbbbbbbbbbbbbbq2w3er'

  it('every param that holds an order id, inside parts too', () => {
    const params: EventMessageParams = {
      deliveryId: ID,
      otherDeliveryId: OTHER,
      addOnId: ID,
      jobId: OTHER,
      newLegIds: `${ID}, ${OTHER}`,
      stack: { part: 'STACK_PAIRED', params: { otherDeliveryId: OTHER } },
      more: [{ part: 'ADD_ON', params: { jobId: ID } }],
    }
    const stored = JSON.parse(JSON.stringify(params))
    expect(namedEventParams(params, names)).toEqual({
      deliveryId: 'nxykvk',
      otherDeliveryId: 'q2w3er',
      addOnId: 'nxykvk',
      jobId: 'q2w3er',
      newLegIds: 'nxykvk, q2w3er',
      stack: { part: 'STACK_PAIRED', params: { otherDeliveryId: 'q2w3er' } },
      more: [{ part: 'ADD_ON', params: { jobId: 'nxykvk' } }],
    })
    // The record itself is left as it was.
    expect(params).toEqual(stored)
  })
})

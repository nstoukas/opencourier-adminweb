// Spec 0108 (AC-23, AC-24): the pages a dispatcher may open, written here by hand from the spec's Access table, against
// every page file in both directions. A new page is for admins until someone adds it here and in navGroups.
import fs from 'fs'
import path from 'path'
import { mayOpen } from '../../components/layouts/navGroups'

const DISPATCHER_MAY_OPEN = [
  '/', // the board, with the dispatch stop
  '/split-requests',
  '/sos',
  '/sos/[sosId]',
  '/chat/[[...threadId]]',
  '/product-reports',
  '/address-notes',
  '/deliveries',
  '/deliveries/[deliveryId]',
  '/couriers',
  '/couriers/[courierId]',
  '/partners',
  '/partners/[partnerId]',
  '/shift-slots',
  '/404', // a wrong address is wrong for everyone (row 391)
]

const PAGES = path.join(__dirname, '../../pages')

// Next's route for each page file: "couriers/[courierId].tsx" is "/couriers/[courierId]".
function routes(folder = ''): string[] {
  return fs.readdirSync(path.join(PAGES, folder), { withFileTypes: true }).flatMap((entry) => {
    const name = folder ? `${folder}/${entry.name}` : entry.name
    if (entry.isDirectory()) return routes(name)
    return [`/${name.replace(/\.tsx?$/, '')}`.replace(/\/index$/, '') || '/']
  })
}

// _app and _document are not pages; the sign in is public, so nothing guards it.
const SIGNED_IN = routes().filter((route) => !['/_app', '/_document', '/login'].includes(route))

it('every route named for a dispatcher is a page', () => {
  expect(SIGNED_IN).toEqual(expect.arrayContaining(DISPATCHER_MAY_OPEN))
})

it('of every page file, a dispatcher may open exactly the named ones, and an admin all', () => {
  expect(SIGNED_IN.filter((route) => mayOpen('DISPATCHER', route)).sort()).toEqual([...DISPATCHER_MAY_OPEN].sort())
  expect(SIGNED_IN.filter((route) => !mayOpen('ADMIN', route))).toEqual([])
})

it.each(['/couriers/new', '/partners/new', '/partners/[partnerId]/edit', '/logins', '/logins/[loginId]', '/charges', '/a-new-page', '/couriers/a-new-page'])(
  '%s is closed to a dispatcher',
  (route) => {
    expect(mayOpen('DISPATCHER', route)).toBe(false)
  },
)

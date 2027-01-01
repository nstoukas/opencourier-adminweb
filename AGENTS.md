# opencourier-adminweb

## Overview

The co-op admin dashboard: Next.js 16 (built with webpack), React 18, Redux, Radix UI, Tailwind, TanStack Table,
maps. Dev server on port 3080, talking to the backend's `admin` API.

**Read the workspace rulebook first: [`../AGENTS.md`](../AGENTS.md).** This repo sits inside the co-op workspace, and that file binds it: co-op values, locked decisions, domain language, boundaries, and the skill workflow every change goes through ("How work gets done here"). Tools that stop at this repo's git root will not find it on their own. This file only adds what is specific to this component.

## Key files

| File | Owns |
|---|---|
| `src/backend-admin-sdk/` | Checked-in admin SDK with no generator, so it is edited by hand |
| `src/shared-types/` | Private copies of backend enums with `*_TO_HUMAN` label maps |
| `src/api/` | Calls into the SDK |

## Commands

Yarn 1.22, **not Corepack**: run `node node_modules/.bin/next dev --webpack -p 3080` and
`node node_modules/.bin/jest`. Full list in the workspace rulebook.

## Gotchas

- A backend enum gaining a value does not reach the UI by itself: update the copy in
  `src/shared-types/` and its label map.
  `src/shared-types/backend-types.test.ts` compares every copy with the backend's (row 170). Two label maps differ on
  purpose: `STATUS_TO_HUMAN` and `COURIER_STATUS_TO_HUMAN` hold this dashboard's on screen labels ("Assigning
  Courier", "Last Call"), not the backend's lower case values; their keys must still match.
- The generated SDK's nullability is unreliable, so a null check that looks redundant may be load-bearing.
- The hand edited SDK's own unions and the private lists in modules are compared with the backend, both ways, in
  `src/test-utils/handMirrors.test.ts` (rows 181, 192): a new copied list needs a `MIRRORS` line, read from a Prisma enum, a
  shared-types enum, or a union the backend writes in its own source (`backendFile`).
- Radix does not return focus when a dialog here closes (focus falls to the page). Pass
  `onCloseAutoFocus`, prevent its default and focus the opening button yourself, as
  `PartnerCustomersCard` does.
- A new setting in the hand edited SDK needs both its Dto (reading) and its AdminInput serializer
  (saving); without the second, a save drops it silently.
- `OFFERED`, `OFFER_EXPIRED`, `OFFER_WITHDRAWN` and `NO_COURIER_AVAILABLE` are platform events: in the enum copy, never
  in `STATE_MACHINE`, so the admin trigger menu cannot send them. A backend transition left out of the copy on purpose is
  listed in `PLATFORM_ONLY_BACKEND_TRANSITIONS` (`src/shared-types/backend-types.test.ts`), or the parity test fails.
- The admin event menus offer `STATE_MACHINE`'s events only when they are in `ADMIN_PATH_EVENTS`
  (`src/modules/deliveries/utils/adminEvents.ts`, row 176): one per `case` in the backend's `submitDeliveryEvent`, which
  answers any other event as if it worked, less the cases that refuse (`REASSIGNED`, `REJECTED`, `DROPPED_OFF`). An admin act
  with its own route gets its own dialog that takes a `show` prop, so it stays mounted while open (`FinishForRiderDialog`,
  `WithdrawOfferDialog`). A new admin event needs a backend case first, then its name there.
- The backend replaces the instance config's `details` object whole on save: always send the saved details with your change, as `savePayload` in `src/modules/instance-config/settingsDiff.ts` does (spec 0010).
- The co-op settings page keeps the representative's edits as overrides laid over the saved settings; copying the fetched settings into the boxes on every fetch wipes pending changes (row 87 review). A new setting needs an entry in `SETTINGS` there and a bound control in `src/modules/instance-config/cards/`, or the coverage guard fails, and its section in `sectionOf` (`settingSections.ts`), or it does not compile. The page (spec 0102) draws all sections and hides all but the one in the address: a dialog in a section closes itself when `useSection(id).isOpen` turns false, a map is drawn only while it is true, and a reason that stops Save (`Blocker`) names its settings. The backend replaces `details` whole, so its two saves (bar, public page) never run at once.
- A delivery event's `occurredAt` (row 20) is when a step happened; `lateStepOf` in `src/utils/deliveryEventDisplay.ts` is the one rule for showing a step as late (over 60 s) and "Not applied" (also failed, with no `newStatus`). The legs of one order share an `orderReference`: show the short id beside it wherever a delivery is named.
- The value 5 guard (`src/shared-types/regression.test.ts`) fails on any count or grouping of events
  or offers per courier anywhere in `src`.
- A rider's progress is made in the courier app and invalidates nothing here: a page that shows it (deliveries
  list, a delivery, a courier) polls every 30 s while `usePageVisible()` is true. A page read by an id from the URL
  takes RTK Query's `currentData`, so going back between two ids never shows the previous record.
- Every query that pauses while the tab is hidden (`usePageVisible()`) also needs `refetchOnFocus: true` (row 418), or its page shows
  old data on return; `src/redux/refreshOnReturn.guard.test.ts` fails without it and holds the exceptions. `refreshOnReturn.ts` decides when to ask.
- A paged list whose tab or page changes (Reviews, spec 0038) also reads `currentData`: with `data`, the last tab's rows and their buttons stay under the new tab's header until the new list lands.
- An RTK `queryFn` with no result (a 204) returns `{ data: null }`: `{ data: undefined }` makes RTK Query log an error
  (the saved customer delete still does, a follow up of spec 0013).
- RTK Query 1.9.7's hook `reset` is stale inside the handler that triggered the mutation (it holds the render before
  the request), so it does nothing there. To drop an answer from the store, keep the request object
  (`const request = trigger(arg)`) and call `request.reset()` after `unwrap()`, as the API key card and Set New Password
  do for a restaurant's key (spec 0037). A step only its own button may close passes `hideCloseButton` to `DialogContent`
  and ignores other closes in `onOpenChange`.
- Times a co-op enters for the instance (dispatch stops, spec 0014) are Athens time: format with `Intl` and
  `timeZone: 'Europe/Athens'` (`src/modules/dispatch-stop/dispatchStopDisplay.ts`), never the browser's zone. A dialog
  whose title or focus target derives from its open state changes them during Radix's closing animation: keep open and
  mode in separate state (JSDOM has no animation, so a test passes either way).
- The deliveries list's `partnerId` (spec 0017) is the only list filter kept in the URL: read straight from
  `router.query` (skip the request until `router.isReady`), written with a shallow `router.replace`, and a change goes back
  to page 1. A link that sets it must not let the list fetch once without it.

- `SosAlerts` (in `DefaultLayout`, spec 0022) polls `admin/v1/sos?status=current` every 10 s from a Web Worker tick, so a
  hidden tab still alerts. A poll's `isError` must be said in words (RTK Query keeps the last good `data`), and `/sos` never
  shows "No rider has an open SOS." while unreachable. Notifications are asked inside the click, before any await (Safari).

- The Dispatch board (`src/modules/dispatch/`, spec 0034) draws row kinds in one `switch` in `AttentionList`, and a kind it does not know gets a plain Open, so a new backend kind never breaks an older tab. Its "updated N s ago" reads RTK Query's `fulfilledTimeStamp`, because a new `data` object can be the cache returning. A row's dialog tells the list (`onOpenChange`), which keeps that row drawn while it is open (spec 0101): a new dialog in a row must do the same. `DispatchPanel` lives here too; when its own question failed, the board's `dispatchStop` decides running or stopped.

- The value 5 guard's broad patterns for removal requests run only on files about them (a path containing "removal", or a source importing `removalRequestApi` or `shared-types/removal-requests`, or naming `RemovalRequestAdminDto`), so ordinary code like `i++` or `new Map` can fail there. A failure names the file and pattern.

- Chat (`src/modules/chat/`, spec 0034) is one optional catch all page, `src/pages/chat/[[...threadId]].tsx`, so opening a thread keeps the inbox's tab and search. The live socket (`chatLive.ts`) outlives a page change, because its close waits one tick for the next page's `ChatLive`; sign out and a 401 must call `disconnectChatLive` straight away. A page that fills the screen uses `DefaultLayout`'s `fillViewport` (every width) and scrolls inside its own box. Read `error`, not `isError`, for a load notice: `isError` drops while the next try runs, and the words blink.

- Charges (`src/modules/charges/`, spec 0036): a month is the Athens calendar month (`src/utils/athensMonth.ts`, `Intl`), read from `router.query` and skipped until `router.isReady`, never before `FIRST_MONTH` (1970-01). Totals in more than one currency are shown side by side (`chargeTotals.ts`), never summed. No figure there may read as the customer's delivery fee: only `charges.deliveryFeeNote` (`DELIVERY_FEE_NOTE_KEY`) may say "fee" (a text scan test fails otherwise). The Greek statement page is `lang="el"` with its one admin control marked `lang="en"`. A 409 on Mark as billed carries `alreadyBilled` ids, which the hand edited SDK keeps (`src/backend-admin-sdk/src/errors.ts`).

- An assignment past a full box (spec 0043) answers 409 `BOX_OVER_CAPACITY` with `heldUnits` and `deliveryUnits` (kept on `ApiError`).
  `BoxOverCapacityWarning` ties the warning to the rider it was about, the rider select is locked while a request runs, and the
  confirm needs the tick box (`overCapacityConfirmed`); a new admin path that assigns a rider uses the same three pieces.

- Offer reasons (spec 0044): `OfferReasonsCard` words each strategy's `values` (FAIRNESS, NEAREST_COURIER, COURIER_SENIORITY,
  STATIC, ADMIN); a new strategy or key needs a line in `reasonLines`, or the card shows only its heading. The candidates
  table is admin only and per offer: never a count or a list of a rider across offers (the value 5 guard).

- Offline during a booked shift (spec 0049): `ShiftOfflineEventsCard` on the Shift slots page lists the server's order and
  nothing else: no count, badge, grouping, search or sort by rider. The value 5 guard does not cover it; the list's own
  test does, so keep that test when changing the card.

- Rider accounts (spec 0051): `CourierAccountCard` deactivates, reactivates, edits and shows the account history; a list or
  picker that offers riders for work leaves out those with `deactivatedAt` (the backend refuses them anyway).

- Monthly statements (spec 0050): `CourierStatementsCard` downloads the rider's PDF or CSV as a blob through the hand edited
  `StatementApi` (`src/api/statementApi.ts`); every download is recorded and shown to the rider, so fetch the file only on the admin's click.

- Multi leg orders (spec 0046): `legText` (`src/utils/legs.ts`) words "Leg 1 of 2"; `OrderLegsCard` shows the order's legs and
  the ones never created from the get by id answer only (`orderLegs`, `missingLegNumbers`, hand edited SDK).
- Split requests (spec 0047, `src/modules/split-requests/`): the sidebar count polls every 15 s even in a background tab (its
  sound is for an admin on another tab), and plays only when the count rises. A charge's wording is `reasonText` and `greekReason`
  (`src/modules/charges/`), used by the pages, the Greek statement and the CSV: `SPLIT_LEG` and a WAITING line with `splitWait`
  have their own sentences, and a new charge reason needs a case in both.
- `src/i18n/resources/*/server.ts` and `src/shared-types/event-messages.ts` are word for word copies of the backend's templates;
  `src/i18n/translations.test.ts` compares every server code and both event code lists with the backend's files beside this
  repo, both ways and word for word (row 163). It skips with a warning when the backend folder is absent (`REQUIRE_BACKEND=1`
  makes that a failure), and it compares with whatever that folder has checked out, uncommitted edits included, so a green run
  is evidence only against that tree. A new event type also
  needs the enum copy in `src/shared-types/delivery-events.ts` and its `eventType` label in both `deliveries.ts` (row 146).
- A page loads one language (row 442): `AppLanguage` draws the reader's, and the switch fetches the other with `loadTexts`. So no file
  the app runs imports `createI18n` (for tests: it holds both), `resources/en` or `resources/el` whole, except `GreekTexts` and
  `EnglishTexts`; a type import is fine. Words needed in a fixed language live in a small file of their own (`policyNames.ts`,
  `el/chargeStatement.ts`), never through `getFixedT` or `{ lng }`, which would find nothing. Jest has both languages loaded, so
  only a one language instance (`startI18n`) or a browser shows a mistake here.
- `"sideEffects": ["*.css"]` in `package.json` lets the build leave out every part a page does not use. It promises that only
  stylesheets do something by being imported: a new `import './x'` whose file must run gets its name added there, or it is dropped.
- Next 16 on React 18 and webpack (row 444, spec 0120). `next dev` and `next build` need `--webpack`: without it they stop, because of
  the `webpack` setting in `next.config.js`. Never add a `turbopack` setting, which would silence that. `next` is an exact version and its
  own security reminder is off, so somebody has to look: `npx yarn@1.22.22 audit --groups dependencies`.
- The oldest browsers are the `browserslist` in `package.json` (Chrome 109, Safari 15.6): older than Next's own list, on purpose. It
  changes syntax only, so a browser function newer than those needs its own answer, and no regular expression may look behind (`(?<=`). Packages are
  not rewritten for it: after adding or upgrading one, search the built browser files for `static{` and `(?<=`.
- `GoToPage` is drawn through `GoToPageLater` only, which fetches it after the page; its keys (`goToPageKeys.ts`) load at once and may not
  import it. `SosAlerts` is never loaded this way. A press that waits for the list is forgotten at the next
  click or key, and after 8 s, so the list never opens over something the person has started since.
- `MarkdownPreview` is imported with `next/dynamic` only. `../websizes.js` prints what each page of a production build loads.
- A page never draws `DefaultLayout` itself: it sets `Page.getLayout`, so the menu and the SOS check stay in place between pages
  (row 438). Only `charges/statement/[billId]` has none, on purpose: it prints alone.
- The frame (spec 0098): `navGroups.ts` is the one list of pages for the menu, "Go to page" and the phone's bar, so a new page
  goes there. `AlertArea` in `DefaultLayout` measures the SOS strips into `--alerts-height` on the document; anything sticky or
  one screen tall subtracts it (`calc(100svh_-_var(--alerts-height,0px))`, with the underscores). A menu count is a `NavBadge`, never red.
- Two roles (spec 0108): `RoleGuard`, around every page in `_app.tsx`, asks who is signed in before it draws. A new page is for admins
  until its route is in `DISPATCHER_PATHS` (`navGroups.ts`). On a page both roles open, a part for admins asks `useIsAdmin()` and is not
  drawn at all, so its requests are not sent; what both need of the settings comes from `config/dispatch-settings`, never the full
  config. `RoleContext` defaults to `'ADMIN'`, so a test of a dispatcher's page uses `showAs` (`src/test-utils/asRole.tsx`).
- Only a 401 signs out; a 403 stays a 403. A token replaced by the person's own password change is forgiven its late 401
  (`src/api/utils/replacedToken.ts`, `otherTab.ts`), in other tabs too.
- Shift slots and charges (spec 0103): both charges pages move with `MonthNav`, whose arrows are `aria-disabled` and stop at the
  present Athens month, so their tests fix the clock. The bill (`BillStatementPage`) prints: its total stands outside the table
  (a table foot repeats on every sheet), `print:` classes win over the `max-sm:` blocks, and its colours are plain black and white.
- Lists (spec 0099, `src/components/lists`): a list page is `useListPage` (page 1 again when a filter changes), its query,
  `useListPager`, then `<ListBody>` (the states) around `<DataTable>`, and `<ListPager>` after it. Pass the query's result whole:
  `ListBody` reads `currentData` and `error`. `DataTable` calls `cell(row)` as a plain function, so no hooks inside a cell; use a
  component there. `<Table stacked>` makes rows into blocks on a phone; other tables scroll sideways.
- Privacy and the last pages (spec 0104): `NoticeEditor` opens only on an answer received after the page opened (`fulfilledTimeStamp`),
  never a cached one, and a refresh never overwrites typed text. One choice out of a few is `ChoiceRows` (`src/components`). A form's
  main button is not grey for something missing: pressing it says what, under its box, and focuses the first. Locked boxes are
  `readOnly`, not `disabled`, which drops the cursor. A new rider's password stays in `AddCourierPage`'s own state.
- The look comes from the workspace's `design-system-new/` (spec 0082): `src/admin-web-components/styles/theme.css` and
  `src/tailwind-config/opencourier-theme.ts` are generated copies, never edited here. `opencourier-design-system/` is the old one.
- The restaurant form (spec 0105, `src/modules/partners/form/`): Leaflet says `moveend` for a zoom, a resize and our own placing too, so
  `PinFollower` counts only a drag or an arrow key as the admin's move; a new way to move the map must set its `byHand` flag. What Edit sends
  is what differs from the values the page opened with, never from the newest answer. `typedHouseNumber` and `townOf` are copies of
  request-web's `address.ts`, and `serviceArea.ts` of the backend's `isPositionInRegion`: tests compare them. A one box form field is
  `FormBox`, a login shown once is `NewLogin` (`src/components/forms`).
- Detail pages (spec 0100, `src/components/details`): `<DetailPage>` (head and load states; pass the query's result whole, "not found"
  only on a 404), `<DetailColumns main side>`, `<DetailCard>`, `<Timeline>`. The 30 s poll can take an action away while its dialog
  is open: hide a dialog's button with `!can && !open`, and check again on yes that what was asked about has not moved.
- Settings (rows 399, 390): the page sends `basedOnUpdatedAt`, and `LeaveGuard` asks before leaving with unsaved changes. After Back it puts
  the address back with `history.pushState`, not the router, which would write over the entry before it. A policy is shown through
  `payoutPolicyName` with the saved names, never by its code.
- `radixOneCopy.js` (row 393) makes every Radix package use one copy of the layer that handles Escape, so Escape closes an open list
  before its dialog. Check that again after any Radix upgrade.

_Drafted by /audit from the repo, worth a quick human pass. Edit freely: once a line stops matching this draft, later runs treat it as curated and will flag rather than overwrite it._

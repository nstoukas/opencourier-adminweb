# Changelog — co-op fork of `opencourier-adminweb`

This fork adapts [Princeton-HCI/opencourier-adminweb](https://github.com/Princeton-HCI/opencourier-adminweb)
for a Greek workers' cooperative delivering by moped in Volos. It pairs with the co-op
fork of `opencourier-backend`, whose `CHANGELOG.md` documents the endpoints used here.

Everything below sits on top of upstream `main` on the branch
`fix/accepted-event-courier-id` (139 commits, 26 July to 2 November 2026). Each entry names
its commit, and the commit message has the full reasoning and verification notes.

Scope row 444 (a supported Next, spec 0120) was built on the branch `feat/next-16` on 1 January 2027. Next goes from 13.5 to 16.5.3, which gets security fixes until about late 2028. React stays on 18.3.1 and the build stays with webpack, so `next dev` and `next build` are now started with `--webpack`; without it they stop with an error. The oldest browsers are named (Chrome 109, Edge 109, Firefox 115, Safari 15.6), and Next's unused picture resizer is off. The "Go to page" list now loads just after the page, so every page needs less before it works. Asked for too early, it opens as soon as it is there; if its file is lost, the next press tries again.

Scope row 442 (the pages load less) was built on the branch `chore/pages-load-less` on 1 January 2027. Each page loads only the language on show, and no longer the other one, an unused calendar's styles or parts nothing opened. Every page is 13 to 27 % lighter. A language counts as chosen only once its words are on the page: if its file can't be fetched, the page, the cookie and the account stay as they were and a message says so. Tests by agy; reviewed by Fable (fixed).

Scope row 438 (the SOS alert's check rhythm) was built on the branch `fix/sos-check-rhythm` on 1 January 2027. Tests by agy; reviewed by Fable.

The two server sentences of scope row 428 (the phones signed in to a rider's account) were copied on the branch `feat/signed-in-phones` on 27 December. No page changes.

Scope row 420 (a split charge from an undone bill can be taken back, GA) was built on the branch `fix/split-charge-undone-bill` on 26 December, after its backend half. When the app itself waived a split leg's charge, the restaurant's month and the order's page say so, with the time and that the leg ended with no rider to pay, in Greek and English. No name or reason is shown, because no admin did it. Tests by agy; reviewed by Fable and agy (one major, fixed).

Scope row 419 (harsh weather pay reads clearly) was built on the branch `fix/weather-pay-words` on 26 December, after its backend half. On a cancelled order, a payment to a rider that left out the harsh weather supplement of its offer says "without harsh weather". Tests by agy; reviewed by Fable.

Scope row 418 (pages ask again when you come back to the tab) was built on the branch `fix/fresh-on-return` on 26 December, on top of row 416. Pages stop asking the server while their tab is hidden, and used to show old data for up to a minute when you came back. Now each asks once at once, if you were away for 5 seconds or more. The branch also carries the new words of scope row 417: a split leg's charge is taken back because no rider is left on it. Tests by agy; reviewed by Fable.

Scope row 416 (more pay per order in harsh weather, spec 0112, GA) was built on the branch `feat/harsh-weather-supplement` on 26 December, after its backend half. The percentage is on the Rider pay settings, and it only sets how much. The Dispatch page has the switch: the weather, an end time if there is one, and a question first when the end is more than a day away. Under it is the list of periods with who switched each. Every page shows a line while it is on, an order's page shows the amount, and reassigning says what the first rider is paid without it. A dispatcher reads all of it without the buttons.

Scope row 415 (who is booked on each coming shift, and changing one date, spec 0111) was built on the branch `feat/coming-shifts` on 25 and 26 December, after its backend half. The Shift slots page opens on a new Coming shifts tab: each shift of the next 14 days, who is booked, the places free, and a mark when nobody or too few are booked. An admin can close one date, change its number of riders or add a note, and put it back to normal. When two admins change the same date, the second is told, and only the boxes they changed keep their values. A dispatcher reads the list and changes nothing. Tests by agy; reviewed by Fable.

Scope row 414 (correct who cancelled, and waive a restaurant's charge or put it back, spec 0110, GA) was built on the branch `feat/correct-cancel-waive-charge` on 25 December, after its backend half. An order's page has a button to correct who cancelled, and shows what each choice does to the restaurant's charge before you confirm. A charge can be waived or put back with a written reason, unless it is on a bill, which the page names and links to. The restaurant's month shows a waived charge crossed out, with who waived it, when and why, and counts it apart. A dispatcher sees the result but no buttons. Tests by agy; reviewed by Fable and agy, small faults only, fixed.

Scope row 413 (a delivery's page lists its complaints) was built on the branch `feat/complaints-on-delivery-page` on 25 December, after its backend half. A Complaints card shows what each one is about and its status, five to a page, with a link. A dispatcher sees no card, and the list is never asked for.

The two server sentences of scope row 412 were copied on the branch `fix/webhook-inner-addresses` on 25 December.

Scope row 408 (small privacy fixes) was built on the branch `fix/small-privacy-fixes` on 25 December, after its backend half. A new data request tells people with the same name apart by phone and the end of their id, and the request's page links to the person. Closing starts with nothing picked. The copy starts in the person's language. A success answer that is a web page is a failure on every page, and is never saved as a statement.

Scope row 407 (an error page never reads as success in admin) was built on the branch `fix/proxy-error-is-an-error` on 25 December. An error answer that is not JSON, such as nginx's 502 page while the backend restarts, became an empty success, so Erase, Close, Approve and Save could say done while nothing had happened. It is now a failure on every page. An answer with status 200 that is not JSON is still taken as empty.

Scope row 404 (pay still owed after a long outage is paid, spec 0109) was built on the branch `feat/pay-owed-after-outage` on 25 December, after its backend half. Needs attention shows an order whose pay or payment records are still unfinished a day after they were earned, with a coins icon and one of four sentences in Greek and English. It shows no amount, and leaves when the money is written.

Scope row 390 (a payout policy has a name in Greek and in English) was built on the branch `feat/food-outcome-and-policy-names` on 25 December, after its backend half. Each policy has two name boxes and no code to type; its code never changes, so a new name shows on past deliveries too, and a removed policy keeps its name. The Reassign list, the timeline, History, the save bar and the change history use the saved names. An order item's size reads in words.

Scope rows 387 to 389, 391 to 395, 397 to 399 and 402 were built on the branch `feat/second-round-greek-and-more` on 24 December, after their backend halves. The server's refusals, removal reasons, settings history and map tools read in Greek. Planning a stop after noon opens on tomorrow, and cancelling one asks first. A wrong address shows a page with a way back. The keyboard keeps its place after a removal. Escape closes an open list before its dialog (`radixOneCopy.js`). An already answered split says how it ended. Tables fit from 360 to 1280 px. Orders show their short code, also on the bill and the CSV. A deactivated rider is shown as such. Leaving Settings with unsaved changes asks, and a save over newer settings is refused.

Scope rows 384 and 400 (after their backend halves) were built on the branch `feat/second-round-server` on 24 December. A rider's phone may be typed with dashes, brackets or "(0)" and is sent in one form. Closing a data request picks no reason in advance, and leaves out one already ruled out. The restaurant address search says when nothing is found in the co-op's area (row 385).

Scope row 369 (dispatch's screens say what really happened) was built on the branch `feat/dispatch-second-round` on 24 December, after its backend half. Assign and Reassign say that the order is offered and the rider still has to accept it, before and after the click. During a dispatch stop both dialogs say so and their button is off. Under the map, "No riders working" shows only when nobody works.

Scope row 359 (a dispatcher login, spec 0108) was built on the branch `feat/dispatcher-login` on 24 December, after its backend half. A dispatcher sees only the pages and cards they may use, and an admins' page says so instead of signing them out. New Logins page for admins, and Change password for everyone at the foot of the menu; you stay signed in, in every tab of that browser. The menu no longer hides Sign out below the screen when an SOS strip stands above it.

Scope row 365 (the history names the admin behind every act, spec 0107) was built on the branch `feat/history-names-the-admin` on 24 December, after its backend half. A delivery's history shows which admin did each act, or whose act set it off. A new History page lists what admins did, filtered by admin and by day, with no totals.

Scope row 364 (the delivery page shows both addresses) was built on the branch `fix/second-round-majors` on 24 December, after its backend half. The pickup and drop off cards show the whole address. An erased customer's is not shown.

Scope row 361 (a restaurant without a pickup address isn't said to send orders) was built on the branch `fix/second-round-majors` on 24 December. Its badge, its availability card and the page after adding it say what is missing.

Scope row 360 (the SOS check is never refused by the request limit) was built on the branch `fix/second-round-majors` on 24 December, mostly in the backend. Here the SOS page's reads of the rider's phone and emergency contact stop while the browser tab is hidden.

Scope row 347 (Change status says when the server changed nothing) was built on the branch `fix/change-status-says-nothing-changed` on 24 December. When two people act at once the server can answer 200 and leave the admin's step out. Change status now reads the answer and says where the delivery stands, and Cancel delivery no longer says "cancelled" unless it was. The unused `Form` component and the `react-hook-form` package are gone.

Scope row 349 (a Greek number with an extra 0 is saved so it can be dialled) was built on the branch `fix/greek-number-extra-zero` on 24 December. "+30 (0)691 234 5678" is saved as +306912345678, for a rider's emergency contact and the co-op's dispatch line, as in the backend; any other number with a 0 after +30 is refused. Numbers of other countries stay as typed.

Scope row 346 (the old status page is gone) was built on the branch `chore/remove-old-status-page` on 23 December. `/deliveries/<id>/status` was linked from nowhere: Change status and Cancel delivery on the delivery's own page do its work. The page, its form, its texts and its tests are deleted, with three packages only it used (`lodash`, `zod`, `@hookform/resolvers`); its address is now a 404.

Scope row 334 (an offer an admin accepts for a rider is recorded as the admin's) was built in the backend on 23 December; here only its new sentence (`ACCEPTED_BY_ADMIN`, English and Greek) is copied, on the branch `feat/admin-accept-on-record`.

Scope row 332 (a restaurant's address is checked before it is stored) was built in the backend on 23 December; here only the copied type changes: the street of a delivery's address may be missing.

Scope row 316 (the menu and page frame in the new design, spec 0098) was built on the branch `feat/admin-frame` on 23 December. All 17 links stand in three groups, with Shift slots, Complaints, Reviews and Address notes now under People. "Go to page" opens any of them by typing its name (Ctrl K, or ⌘K on a Mac), with or without accents and also with the other keyboard on. SOS strips stand over the whole page and stay in sight while it scrolls. The numbers in the menu are no longer red; an overdue one, and every split request, carries "!". No backend change.

Scope row 317 (the lists in the new design, spec 0099) was built on the branch `feat/admin-lists` on 23 December. The twelve list pages share one table, one filter row, one pager and one set of states. On a phone each row is a block with all its facts and buttons, and no list scrolls sideways. A list says whether it loads, failed, is empty or matches nothing, where Deliveries, Couriers and Restaurants said "No results." for all of them; a failed refresh keeps the rows and says from when they are. The Assign dialog no longer closes by itself every 30 seconds. `@tanstack/react-table` is removed. No backend change.

Scope row 318 (the detail pages in the new design, spec 0100) was built on the branch `feat/admin-details` on 23 December. A delivery, a courier, a restaurant, an SOS, a complaint and a data request share one head, one layout and one timeline. A delivery has a Rider card with the rider, their phone while the job is under way, and every action. Change status asks in a dialog of the app, and sends nothing if the offer moved to another rider while it was open. The five other dialogs no longer close when a refresh takes their button away. The table of the other riders compared left the screen; the server still records it. An SOS has a button that calls the rider. "Not found" shows only when the record does not exist. No backend change.

Scope row 319 (the Dispatch board and Messages in the new design, spec 0101) was built on the branch `feat/dispatch-messages` on 23 December. The panel that stops dispatch moved from Deliveries to the board; Deliveries keeps one line, only while dispatch is stopped. What needs attention stands before the map, each row with an icon for its kind, and the three marks on the map differ by shape as well as colour. A dialog opened from a row stays open when the row changes or leaves the board; before, it closed and lost the choice. In Messages an icon says rider or restaurant, an unread conversation says "New" beside its dot, and the name opens the person's page. A failed "Show earlier messages" can be tried again, where it used to vanish for good, and a conversation that did not load is no longer marked read. The unused Avatar component and its package are gone. 6,442 tests pass.

Scope row 320 (the settings page in the new design, spec 0102) was built on the branch `feat/admin-settings` on 23 December. A menu lists the 17 sections and one shows at a time; each has its own address, so Back, a reload and a bookmark work. On a phone the menu is a page of its own. One save bar holds the changes of every section, says what stops the save and why a save was refused, and each line leads to its box. The menu marks sections with unsaved changes. The rider pay policies have a Discard, the public page editor asks before it drops typed text, and the change history is asked for only when opened.

Scope row 342 (shift slots, charges and the printed bill in the new design, spec 0103) was built on the branch `feat/admin-shifts-charges` on 23 December. The week of shift slots stands as seven columns on a wide screen; the dialog says what is wrong under each box, all at once. Both charges pages have the month between two arrows, which stop at the present month, and one restaurant's month shows how many lines stand behind each total. Mark as billed adds up the ticked lines as you tick. The bill prints black on white with the table's head on every sheet, and is readable on a phone. Greek says «ώρα Ελλάδας» everywhere. No backend change.

Scope row 343 (Privacy, sign in and the last admin pages in the new design, spec 0104) was built on the branch `feat/admin-last-pages` on 23 December. Privacy says at the top which erasing jobs have stopped, and lists those first. A notice is edited with one pair of tabs that turns the text and its preview together; what stops an approval is said as you type, also for the text that is not on show, a blank one included. Adding a courier is a page, `/couriers/new`, that says every mistake at once and gives the new login with a Copy button for each part. Close SOS and Answer a review have large choices, and their button says what is missing instead of staying grey. No backend change.

Scope row 344 (add and edit a restaurant as pages, spec 0105) was built on the branch `feat/restaurant-form-pages` on 23 December. `/partners/new` and `/partners/<id>/edit` replace the long dialog. The pickup point is set on the co-op's own map: search for the address, or move the map under the pin, by hand or with the arrow keys. The boxes for latitude and longitude are gone. A pin outside the area the co-op serves is said at once, where until now it was saved and every order refused. Mistakes stand under their boxes, all together, and a refusal stays on the page. Edit sends only what was changed. The address search is the co-op's own; Google's search, its key and the packages `@react-google-maps/api`, `use-places-autocomplete` and `@radix-ui/react-popover` are removed. Needs the backend's `GET admin/v1/address-search` of the same row.

The test suite went from **no test runner** to **141 passing tests**, and lint went from
**impossible to run** to **74 problems, then 2**.

The editable pay settings (the first entry under Added) were built on the branch
`feat/editable-pay-settings` and merged into `fix/accepted-event-courier-id` on 30 September.
With them the suite is at **233 passing tests**, and lint and typecheck are unchanged.

Scope row 308 (new design foundation) was built on the branch `feat/new-design-foundation` on 22 December, from spec 0082. It changes the look only. Colours, corners and sizes come from two files generated from the design's `tokens.json` (`theme.css` and `opencourier-theme.ts`), copied byte for byte; a test compares them. Fields have a darker edge, outline buttons their own lighter one, cards are flat, and one focus ring is used everywhere, red buttons included. A button with a long Greek label on two lines grows instead of spilling. Tables, tabs, switches and the other parts only this app has follow the design as well. No page is redrawn yet. Reviewed by Fable; tests written by agy; every page seen in a browser in Greek at 360 and 1280 px.

Scope row 324 (dispatch records what happened to cancelled food) was built on the branch `feat/dispatch-records-food` on 22 December, from spec 0081. The Cancellation card of a delivery cancelled after pickup has a button, Record what happened: Returned (with the time it came back) or Not returned, and a note. A Not returned can be corrected to returned. A time more than 3 hours after the cancellation is asked about once more. The card now says who recorded it, the rider or dispatch, and when, and says so when a return has no pay for the trip back. In the timeline a step an admin recorded late reads "recorded", not "arrived". Reviewed by Fable; tests written by agy; used in a browser in Greek and English.

Scope row 49 (zero is a valid value for every co-op setting) was built on the branch
`fix/zero-valid-settings` and merged in on 30 September. With it the suite is at **261 passing
tests**, and lint and typecheck are unchanged.

Scope row 51 (the delivery fee as a base fee plus a per km fee, spec 0001) was built on the branch
`feat/base-fee-per-km` and merged in on 1 October. With it the suite is at **277 passing tests**, and lint
and typecheck are unchanged.

Scope row 50 (Instance configuration reports saves honestly) was built on the branch
`fix/honest-config-saves` and merged in on 1 October. With it the suite is at **296 passing tests**, and
lint and typecheck are unchanged.

Scope row 55 (remove the dropped registry from Instance configuration) was built on the branch
`fix/drop-registry-controls` and merged in on 1 October. With it the suite is at **291 passing tests**
(18 tests of deleted code went, 13 new ones came), and lint and typecheck are unchanged.

Scope rows 5 (the merchants code removed) and 93 (the delivery status and chat pages) were merged
in on 25 October, and scope row 63 (the OpenCourier design system) was built on the branch
`feat/design-foundation` and merged in on 26 October. Typecheck is down to 36 errors and lint to 0.

Scope row 61 (offer expiry set by the co-op, spec 0002) was built on the branch
`feat/offer-expiry`, on top of row 63, and merged in on 26 October together with its backend and
mobile halves. With it the suite is at **475 passing tests** (the settings coverage guard passes
again, since this page now shows the three new settings), typecheck stays at 36 errors and lint
at 0.

Scope row 86 (the admin sign in and app shell) was built on the branch `feat/admin-shell`, on top
of rows 63 and 61, and fast forwarded in on 26 October. With it the suite is at **529 passing
tests**, typecheck is down to 35 errors (the `chatToken` line is gone) and lint stays at 0.

Scope row 26 (saved customers for restaurants, spec 0005) was built on the branch
`feat/saved-customers` and fast forwarded in on 26 October, together with its backend and
request-web halves. With it the suite is at **583 passing tests**, typecheck stays at 35 errors
and lint at 0.

---
Scope row 30 (Platform Work Directive readiness, spec 0038, GA) was built on the branch `feat/platform-work-directive` and merged in on 19 November. Reviews joins the Co-op group in the sidebar, with the number of open requests on a badge that turns red with a "!" while one is overdue (and shows "?" when the count could not be loaded). The Reviews page has Open, Answered and Withdrawn tabs; open requests come first by due date with days left or "Overdue" in red, each with its rider, topic, note and a link to the delivery's timeline. Answer asks for an outcome and a reason; on a changed answer about a delivery it takes an optional pay correction in euro (a comma or a dot, at most two decimals), refused above the co-op's cap and held back while the cap is loading, and a second step repeats the amount before anything is sent, with focus on Back rather than on the button that pays. The delivery's timeline reads the three review events as "No status change". Instance configuration gains a Review requests card with the two new settings and a Change history card: every recorded change with its time in Athens, the setting, old and new values and the admin's login. The hand edited SDK reads the review routes, the two settings and the change list. Reviewed by Fable and by agy; the findings that held were fixed and agy's tests for them bite. Checked in the browser. Decisions 30.9 to 30.11. With it the suite is at **2382 passing tests**; typecheck and lint are unchanged.

Scope row 111 (chat between dispatch, riders and restaurants, spec 0034) was built on the branch `feat/chat` and merged in on 18 November. Messages, under Run the day with a count of unread threads, lists every rider's and restaurant's thread (Unread, Couriers, Restaurants, All; search by name or order) with an unread mark, never a number per person. A conversation shows who and what they are working on, a Call link, each colleague's name on dispatch's messages and "Sent", never whether the other side read it. Messages arrive live, with a soft sound for a rider's or restaurant's message; a failed send stays with "Not sent, click to retry". Quick replies fill the box. A rider's and a restaurant's page have a Message button (disabled, with the reason shown, for a restaurant with no login), the Dispatch board has an Open Chat row for an unread thread, and Settings edit both preset lists and the retention days. Signing out closes the live connection. Reviewed by Fable; every finding ruled and fixed with tests. Decisions 111.6, 111.7, 111.10, 111.11 and 111.15. With it the suite is at **2078 passing tests**; typecheck and lint are unchanged.

Scope row 115 (chat loose ends) was built on the branch `fix/chat-loose-ends` and merged in on 18 November. On the Messages page's Unread tab, opening a conversation reads it and the server then leaves it out, so a search said "No conversation matches" while that conversation was open. The open conversation now stays in the list, shown as read, in its place by time, for as long as it is open under the same tab, search and page (`ThreadList`, `withKeptThread`). Reviewed by Fable; its finding that the first version could lose the row on a return to a cached search was fixed before merge. Decisions 115.1 and 115.3. With it the suite is at **2110 passing tests**; typecheck is unchanged.

Scope row 109 (what each restaurant owes, spec 0036, GA) was built on the branch `feat/restaurant-charges` and merged in on 18 November. A Charges page in the sidebar's Co-op group lists each restaurant's charges for an Athens calendar month, with a month switch that stops at January 1970, earlier months still unbilled, and a CSV. A restaurant's month (`/charges/[month]/[partnerId]`) lists every line and lets an admin Mark as billed (every unbilled line ticked to start, an optional invoice number); a 409 from a colleague's bill reloads the list and names the lines already billed by order and Athens time. Its bills can be undone with a reason, and each has a printable Greek statement (`/charges/statement/[billId]`, opened in a new tab). Totals in two currencies are shown side by side, never summed. The restaurant's own page shows what it still owes this month. The SDK keeps a bill's `alreadyBilled` ids on a 409. Reviewed by Fable and agy; verified 13 of 14 criteria live. Decisions 109.1 to 109.7. With it the suite is at **2241 passing tests**; lint and typecheck are unchanged.

Scope row 110 (a restaurant's API key and its password, spec 0037) was built on the branch `fix/restaurant-api-key` and merged in on 19 November. A restaurant's page has an API key card: when the current key was made (Athens time), "No API key.", or, with no login, "No login, so no API key." with both buttons off. New API key makes a key at once when there is none, and asks "Replace the API key?" first when there is one; Remove key asks too. A new key appears once in a panel (the key in a read only field with focus, Copy, Done): Escape, a click outside and the corner X do nothing there, only Done closes it, and the key is dropped from the Redux store as soon as it is read (the request's own `reset()`, since RTK Query 1.9.7's hook `reset` is stale in the click handler). Set New Password shows the same panel when the password change replaced a key. `DialogContent` gains an optional `hideCloseButton`. The hand edited SDK reads `apiKeyCreatedAt`, the two key routes and `rotate-password`'s new answer. Reviewed by Fable; checked in the browser, which found a duplicate React key the suite missed (fixed). Decisions 110.1 to 110.7. With it the suite is at **2289 passing tests**; typecheck and lint are unchanged.

Scope row 24 (a rider asks dispatch to come off an order, spec 0035) was built on the branch `feat/removal-requests` and merged in on 10 November. Each open request is a row on the Dispatch board naming the rider, the reason, Paid or Not paid and the note, with one click Approve, Decline with an optional sentence, and Open. When the food is already picked up the row says approving cancels the order, and Approve turns red. The settings page has a Removal reasons card to add, edit and remove reasons and to set `returnTripPayPercent`. The delivery page lists each request: who asked, the reason, the note, the status and who decided. The seven new events have names on the timeline. No screen counts or ranks requests per rider, and the value 5 guard now scans for that. Decisions 24.28 to 24.31 and 24.55 to 24.59.

Scope row 90 (the Dispatch board, spec 0034) was built on the branch `feat/dispatch-board` and merged in on 9 November. `/` is now Dispatch: four totals, the Needs attention list and a live map, refreshed every 10 s while the tab is visible. A report can be marked handled from the list, and a delivery's page shows who handled it.

Scope row 23 (restaurant delay pay and leaving a late order, spec 0033) was built on the branch `feat/wait-pay` and merged in on 9 November, behind `waitPayEnabled`, off by default. A "Restaurant delays" section on the Co-op settings page holds the Delay pay switch, the free minutes, the pay per minute and the minutes before a rider can leave. The delivery page lists what the restaurant was charged for waits ("Restaurant delay charges"), the issue list has "Marked ready but not ready", and the private event type copy gains `WAIT_UNDISPATCHED` and `COURIER_PAID_FOR_WAIT`.

Scope row 36 (paid and unpaid time per shift, spec 0040) was built on the branch `feat/time-worked` and merged in on 20 November. A new Co-op → Time worked page shows the co-op's hours by day or by Monday week over a chosen range (at most 92 days, kept in the URL): riders who worked, time worked, jobs, paid waiting, unpaid time and its share, money, money outside a recorded shift and € per hour. It has no sort, no link and no field naming a rider, and a week cut by the range says which part it covers. A rider's page gains a Time worked card with the same days, shifts, breaks and records the rider sees, plus the admin who made an admin caused change; it refreshes with the page while its range includes today, and shows dates on times past midnight. Instance configuration gains a Time worked card for `shiftBreakMinutes`. Commits `c5fc3ac` to `df67553`; decisions 36.44 and 36.49.

Scope row 53 (an upper limit on the co-op fee %, spec 0041, GA) was built on the branch `feat/fee-ceiling` and merged in on 20 November. Instance configuration's Pricing card gains a Co-op fee ceiling (%) field beside the fee (a co-op setting, default 25, whole numbers 0 to 100); the fee's hint says "At most 25 %, the co-op's ceiling.", the fee field shows an error while it is above the ceiling, and Save stays off with "Co-op fee (%) is 100, above the co-op's ceiling of 25 %" until the fee or the ceiling changes. The backend refuses the same save and has the last word. Commits `a1f2320` to `3266b81`; decisions 53.1 to 53.3.

Scope row 75 (earnings and one merged history, spec 0042) was built on the branch `feat/earnings-history` and merged in on 20 November. A rider's Time worked card now shows what the rider sees in the app: each week's and each day's four figures (€ per hour worked, € per hour on a job, € per paid km, the typical pickup wait), then each day's job rows (accept time, "restaurant → area" linking to `/deliveries/<id>`, km, minutes, the end label, money), with no reach limit for admins. A day with a job shows even when it had no work time and no money, an end label adminweb does not know yet shows as its code, and the jobs are grouped by day once per answer instead of on every render (review fixes). No average across riders, no colour and no mark: these figures are never a ranking. Reviewed by Fable (approve with nits), every finding ruled and the accepted ones fixed; tests by agy, each important one shown to fail with its bug put back. Commits `29e2c3d` to `7de9b60`; decisions 75.41 and 75.43 to 75.46. With it the suite is at **2549 passing tests**.

Scope row 122 (the admin courier card words a break under a minute) was built on the branch `fix/admin-break-under-a-minute` and merged in on 20 November. On a courier's page, the Time worked card printed a break shorter than a minute as "Break 01:35 to 01:35", while the rider's app (row 120) reads "Break at 01:35, under a minute" for the same record. The card now uses the same rule (under 60 seconds, `isUnderAMinute` in `timeWorkedFormat.ts`) and the same words. The line is never hidden, and longer breaks read as before. A short break on another day than the shift's start keeps the card's date, like every other time on it ("Break at Fri 20 Nov, 00:20, under a minute"). Seen on dev beside the phone. Reviewed by Fable (approve with nits); tests by agy, each important one shown to fail with its bug put back. Commits `e61b0ce` to `0431049`. With it the suite is at **2558 passing tests**.

Scope row 9 (the box model, spec 0043, GA) was built on the branch `feat/box-model` and merged in on 21 November. The deliveries list has a Size column and a delivery's page a Box size line ("Medium, 50 units", with "assumed" when the restaurant sent no size). Instance configuration has a Box card: the box units of Small, Medium and Large (the save bar refuses Small above Medium or Medium above Large) and the size an order sent with none counts as. When an assignment or a reassignment would put a rider past a full box, the backend answers 409 with what the rider holds and what the order takes; the dialog shows that warning, and the confirm ("Assign anyway", "Reassign anyway") works only after the admin ticks "I checked with the rider that this order fits". The warning belongs to the rider it was about, and the rider choice is locked while a request runs (review fixes). Checked in a real browser. Reviewed by Fable (changes requested, every finding ruled, the majors fixed); tests by agy, each important one shown to fail with its bug put back. Commits `1b51c2a` to `21de858`; decisions 9.9 to 9.13. With it the suite is at **2635 passing tests**.

Scope rows 12 and 13 (the fairness matcher and its weights, spec 0044, GA) were built on the branch `feat/fairness-matcher` and merged in on 21 November. Instance configuration has a Fairness card (the three weights, how many of the nearest riders are compared, the minutes online before a rider's own pay per hour counts; the save bar refuses all three weights at 0), and Fairness joins the matcher choices. A delivery's page shows "Why each offer went to its rider": for every offer, when, the rider, the matcher, the weights, the chosen rider's road time, pay per hour today and waiting, and for a fairness offer a table of every rider compared (admin only). Reviewed by Fable (approve with nits, fixed); tests by agy, each important one shown to fail with its bug put back. Commits `a2384f6` to `b1237fc`. With it the suite is at **2700 passing tests**.

Scope row 79 (shift priority in dispatch, spec 0049, GA) was built on the branch `feat/shift-priority` and merged in on 21 November. Instance configuration's Fairness card gains "Weight of being on a booked shift" (0 to 100, starts at 0, only while Shifts is on, outside the "cannot all be 0" rule). A delivery's offer reasons show the shift weight, "On a booked shift" and an On a shift column for offers made while Shifts was on. The Shift slots page gains "Offline during a booked shift": items newest first with the rider, shift, time and cause, a Followed up button (a 409 says another admin did it first), and who followed up for 7 days; no count, grouping, search or sort by rider (`d71de5d`, `6368566`; tests by a Fable subagent while agy was out of quota, `a07fe63`). Owes a cross family review (`/crosscheck review`) once agy is back.

Scope row 108 (rider account upkeep, spec 0051, Beta) was built on the branch `feat/rider-account-upkeep` and merged in on 21 November. A rider's page gains an Account card: active or deactivated, the login email, the emergency contact, Edit details, Deactivate (a reason, a confirm naming the effects) or Reactivate, and the account history with the admin who acted. The couriers list labels deactivated riders and has a Deactivated tab; the assign and reassign pickers leave them out. Hand edited SDK: `CourierAccountApi`, `deactivatedAt`, email and emergency contact on the update input (`5a1bb83`, `43cf61a`; tests by a Fable subagent while agy was out of quota, `6ac04a8`, `1b7e172`).

Scope row 123 (the admin SOS screen shows the rider's emergency contact, small, Beta) was built on the branch `feat/sos-emergency-contact` and merged in on 22 November. An open SOS incident's page shows the rider's emergency contact (name, and the phone as a `tel:` link) from the rider's account, polled every 10 s like the incident; a rider with none reads "No emergency contact", a failed load says so and links the rider's page, and a contact already loaded stays if a later poll fails (`135feaa`, review fix `0d73b16`; tests by agy, `a52ac60`, `1976efc`).

Scope row 76 (monthly statements, spec 0050, Beta) was built on the branch `feat/monthly-statements` and merged in on 21 November. A rider's page gains a Statements card: pick a finished month and a language (Greek or English) and download the PDF or CSV the rider sees; below it, the downloads admins made of this rider's statements, newest 50, with the admin and time. Each download is recorded and shown to the rider. Hand edited SDK: `StatementApi` (`92b1d28`; tests by a Fable subagent while agy was out of quota, `da2e042`).

Scope row 10 (multi leg orders, spec 0046, GA) was built on the branch `feat/multi-leg-orders` and merged in on 21 November. The deliveries list says "Leg 1 of 2" under the reference; the delivery page shows the leg in its Order card and an "Order in 2 legs" card with each leg's status, rider and link, and any leg never created. Hand edited SDK: `OrderLegAdmin` and four fields on `DeliveryAdminDto` (`63082dc`, `f8d00dc`; tests by a Fable subagent while agy was out of quota, `c477ae0`, `e6a3bf3`). Owes a cross family review once agy is back.

Scope row 83 (complaints both ways with no ratings, spec 0052, Beta) was built on the branch `feat/complaints` and merged in on 22 November. Complaints (sidebar, Co-op group, no badge or count) lists every complaint newest first, filtered by status and by who it is about, never grouped, counted or sorted by rider; a complaint's page shows the text, the rider's reply, the photo a rider attached (fetched through the admin only route; an answer that is not an image shows the could-not-load line) and the outcome, with Record the decision (disabled until the rider has replied), Withdraw at any time and, for a deactivated rider only, Enter the reply for the rider, the first two behind a confirm dialog. A delivery's page can file a complaint about its rider for whoever phoned in, and the hand edited SDK now passes file answers (images, PDFs, CSVs) through instead of turning them into `{}`, which also fixes spec 0050's admin statement downloads, not yet checked live (`aa3ff88` to `5051eab`, review fixes `98846c8`, `96b2435`, `ae214d3`; tests by agy, `31ee041`, `c5eede0`).

The cross family review (agy, `/crosscheck review`) that rows 79, 10 and 11 owed was given on 22 November, and its fixes, built on the branch `fix/agy-owed-reviews`, were merged in the same day. Row 10: after a click on another leg, the delivery page kept showing the previous leg's record, with its Assign, Reassign, Cancel and status buttons acting on that leg, until the new answer landed, because it read RTK Query's `data`; it now reads `currentData`, the answer for this id only, and shows "Loading delivery data." meanwhile (`306c1d0`; tests by agy, `8528660`). Rows 79 and 11 needed no adminweb change.

Scope row 82 (courier notes on addresses, spec 0053, Beta) was built on the branch `feat/address-notes` and merged in on 22 November. Address notes (sidebar, Co-op group, no badge or count) lists the notes riders flagged, with their flags, then a search by street, address or coordinates (no list until something is typed, 20 a page); each note shows its text, place, author (linked to the rider), dates and upvotes, with Delete and Dismiss flags, both asking a second time with focus on the safe choice. Settings gains the address note retention period (30 to 730 days) beside the other retention periods, and the hand edited SDK gains `AddressNoteApi` (`22007b1`, review fixes `a1d95f7`, `27b4518`, `82bc04c`; tests by agy, `9122fc3`, `1b23d56`).

Scope row 128 (auto accept takes stacked pairs) needed only the server's new event wording here: `ACCEPTED_TOGETHER_AUTOMATICALLY` is copied word for word in English and Greek, and the unused `STACK_NOT_AUTOMATIC` is deleted (`efdaea9`, merged 23 November).

Scope row 126 (a reply taken by phone keeps its admin) was built on the branch `fix/reply-entered-by-admin` and merged in on 23 November. A complaint reply an admin entered for a rider now says "entered by a removed admin" ("διαχειριστή που έχει αφαιρεθεί") once that admin's account is deleted, instead of reading as the rider's own words, using the backend's new `replyEnteredForRider` (`cd7438b`; tests by agy, `d2d8c59`). Reviewed by Fable: Approve with nits, no code change.

Scope rows 47 (Greek interface, spec 0054, Beta) and 124 (its loose ends) were built on the branches `feat/greek-interface` and `fix/greek-loose-ends` and merged in on 23 November, with the backend, request-web and courier app halves. Admin is in Greek by default with English available: i18next and react-i18next, the language read from the `oc_lang` cookie on the server so the first render is already in it, and a ΕΛ / EN switch in the sidebar's footer and on the sign in card. Signed in, the switch also saves to the account (`PUT admin/v1/auth/language`; a failed save says so), and at sign in the account's language wins, unless the admin has just picked one on the sign in card. Every page's words moved into `el` and `en` files, `greek.ts` with them (the restaurant statement stays always Greek). Dates and times come from one helper, Athens time and the 24 hour clock in both languages (English dates now read "18/11/2026"), money `1.234,56 €` or `€1,234.56`. A delivery's record shows each event worded from its code in the reader's language; rows written before this show the stored English, with "(recorded in English)" for a reader in Greek. Refusals, the Dispatch board's rows, a restaurant's not accepting reason and the Offline cause read by code, with the server's English as the fallback, and a failure the server never answered shows the page's own sentence instead of developer English. Removal reasons and chat presets are edited as Greek and English pairs, both required on new rows. Row 124: the "Offline during a booked shift" line is worded here from the shift's start and end ("Παρ 20/11, 20:00 έως 23:59"), falling back to the server's English when a time is missing or unreadable (`4b0ac78`, `3c583b9`). A hard coded text ratchet (`eslint-plugin-i18next`) went from 771 to 1. New packages: `i18next` 25.10.10, `react-i18next` 15.7.4, `eslint-plugin-i18next` 6.1.5. Hand edited SDK: `language`, `messageCode`/`messageParams`, `detailCode`/`detailParams`, `notAcceptingCode`/`notAcceptingParams`, `labelEl`, `shiftStartsAt`/`shiftEndsAt`. Commits `da750f2` to `7f20572`; tests by agy, `c9e6ce3`, `6d446d3`. Reviewed by Fable (row 47) and a fresh Opus session (row 124); the findings that held were fixed. With it the suite is at **3413 passing tests** (214 suites), typecheck at 34 errors and lint at 0. The Greek waits for a Greek speaking member's check before go live (scope row 127).

Scope row 144 (how long a skipped rider waits is a co-op setting, GA) was built on the branch `feat/offer-skip-setting` and merged in on 24 November. A rider who declines or misses an offer, hands an order back, leaves a late restaurant, is removed or is reassigned is not offered that order again for a while; that time was a fixed 20 minutes in the backend. It is now the co-op setting `offerSkipMinutes` (whole minutes, 1 to 240, default 20), set on Instance configuration's Offers card as "Skip time after a rider leaves an order, in minutes", with help and a save note in Greek and English. The help says "at least", because each new skip on an order starts the time again for every rider on its list. The hand edited SDK carries the key both ways, the save serializer included, so a save cannot drop it. The backend refuses 0, an empty value, 241 and fractions with a sentence the page shows (`53882bf`, review fixes `90e0001`; tests by agy, `0237f2f`, `8c4cca8`). Reviewed by Fable; its three wording points were fixed.

Scope row 146 (the job records when an add on joins it, GA) was built on the branch `feat/add-on-joined-event` and merged in on 24 November. The backend now writes `ADD_ON_JOINED` on a job an accepted add on joined. Here it is in the event type copy (recorded by the backend only, never in `STATE_MACHINE` or an admin menu, pinned by tests), labelled "One more order added" / "Προστέθηκε μία ακόμα παραγγελία" on a delivery's trail, and its sentence, naming the added delivery and the rider, is copied word for word into the event message list and both server template files, so the trail shows it in the reader's language. A copy check compares those lines with the backend's and reports skipped when the backend is not beside it (`137d624`, review fixes `2ba41ce`, `1c6c3a9`; tests by agy, `f5488cc`, `ad9feef`, `107445f`, a mechanical fix `eeb51d3`). Reviewed by Fable; the findings that held were fixed.

Scope row 147 (how long a declined pair stays apart is a co-op setting, GA) was built on the branch `feat/pair-block-setting` and merged in on 24 November. After a rider declines or misses two orders offered together, the same two are kept from being offered together again for a while; that was a fixed 20 minutes in the backend and is now the co-op setting `stackPairBlockMinutes`, set on Instance configuration's Two orders card as "Minutes before a turned down pair can be offered together again" (whole minutes, 0 to 60, default 20). The help says what 0 does: the same pair can go to another rider at once, while the skip time still keeps the rider who declined away. The field is in the save bar, the Two orders success note and both hand edited SDK models. The same card's stacking help no longer says the phone never accepts a pair by itself: since row 128 a rider on auto accept takes a pair like a single order (`0cc19e7`, review fixes `663973d`; tests by agy, `bfcd509`). Reviewed by Fable.

## Added

On 2 November the admin stack built from 27 October to 2 November was merged in, from row 66
(rider issue reports) to row 71. The GA rows (pay and matching) among them have the entries
below; the others are recorded in the workspace's scope and walkthroughs. With them the suite is
at **1022 passing tests**. The co-op settings redesign (row 87, branch `feat/coop-settings`) is
not in this merge.

### Product reports (scope row 15, spec 0032)
Built on `feat/product-reports` and merged on 9 November, with the backend, request-web and courier app halves.
- A Product reports card on the delivery page, with Add report and Resolve, and a Product reports page with Open, Resolved and All.
- 1716 tests pass; put backs by hand. Reviewed by Fable.

### Timed offers settings (scope row 22, spec 0031) and the Wait record card (scope row 25, spec 0030)
Built on `feat/offer-timing` and `feat/wait-record`, merged on 9 November with their backend halves.
- **Timed offers.** A switch (off by default), the lead minutes and how many riders are compared, in the Offers card.
- **Wait record.** On a restaurant's page: its average rider wait past ready time, late share and real prep time over 7, 30 or 90 days, and a button to adopt the real prep time as the usual one.
- 1651 tests pass; put backs by hand. Reviewed by Fable; Timed offers also by agy.

### A restaurant's availability (scope row 34, spec 0029): `65d20ec` to `cdc80e1`
Built on the branch `feat/busy-pause` and merged on 9 November, with the backend and request-web halves.
- An Availability card on the restaurant's page: its state, Disable with a reason, Enable, and the last 50 changes with who made them.
- 1569 tests pass; put backs by hand. Reviewed by Fable and agy.

### Each restaurant's usual prep time (scope row 21, spec 0023): `db219ab` to `3096bfb`
Built on the branch `feat/ready-signals` and merged on 9 November, with the backend, request-web and courier app halves.
- "Usual prep time (minutes)" on the restaurant form, 0 to 90, starting at 15. An emptied box is refused, on create as on edit.
- `READY_DELAYED` and `FOOD_READY` are in the event enum copy, never in `STATE_MACHINE`.
- 1528 tests pass; put backs by hand. Reviewed by Fable and agy.

### Shift slots, and the Shifts settings (scope row 77, spec 0026): `00a171f` to `e356229`
Built on the branch `feat/shift-slots` and merged on 3 November, with the backend half.
- **A Shift slots page** (Co-op group in the sidebar):
  - slots by weekday;
  - Add slot and Edit in one dialog (HH:mm, 24:00 for a midnight end);
  - Remove after a confirm;
  - each slot's History;
  - Show removed slots;
  - a notice while Shifts are off.

  A 409 reads the slots again, and focus returns to the opener, or to Add slot when the opener is gone.
- **A Shifts card** on the settings page: the switch and the notice to drop a shift, in hours.
- Tests by a fresh Claude subagent while agy was out of quota: 1479 pass; put back by hand. Reviewed by Fable
  (approve with nits; fixed in `2d8509b`).

### Search on the restaurants list (scope row 106): `48c5ef8`, `2d8fb8b`
Built on the branch `feat/restaurant-list-search` and merged on 3 November, with the backend half.
- A "Name, street or email" box. It ignores case and accents, sends 300 ms after the last key, and starts
  again from page 1. The hand edited SDK sends `search`.
- Tests by a fresh Claude subagent while agy was out of quota: 1319 pass; put back by hand. Reviewed by Fable.

### The restaurants list, a restaurant's page and Add a restaurant (scope row 91, spec 0024): `9973a57` to `eb60c94`
Built on the branch `feat/restaurants-redesign` and merged on 3 November. No backend change.
- **List.** Each restaurant shows its address under its name, or "No pickup address". The other columns are
  phone, sign in email, member since and an Open button. Search waits for the backend (row 106).
- **A restaurant's page.** It has:
  - a breadcrumb and "Member since";
  - Live now: the server's count of deliveries that have not ended;
  - a read only pickup pin map with the contact details and the webhook;
  - the 10 newest deliveries;
  - the saved customers card.

  It shows no money figure per restaurant, because the delivery fee is the customer's.
- **Add a Restaurant.** It sends the same request as before. The new Restaurant Added panel shows the email and
  password once, with Copy All. Escape and outside clicks can't close it by accident, and the password is
  forgotten once the dialog closes. Edit Details and Set New Password give focus back to their buttons.
- `DeliveryRow` and `memberSince` are shared with the courier page; `PartnerSummaryCard` is removed.
- Tests by a fresh Claude subagent while agy was out of quota: 1300 pass; put back by hand. Reviewed by Fable
  (approve with nits; fixes in `5b45a7b`). Verified live: add, edit, new password, both pages at three widths.

### Floor and doorbell on the delivery page (scope row 99, from spec 0016): `3632841`, `f4a12b4`
Built on the branch `feat/pin-corrections-shown` and merged on 3 November.
- **Their own rows.** The delivery page's Drop off card shows Floor and Doorbell as fields (a dash when
  empty); they used to be readable only inside the composed note. The hand edited SDK reads and writes
  both, and a missing field reads as null.
- **The pin correction has a name.** The event type copy learns `DROPOFF_POINT_CORRECTED`; the timeline
  says "Dropoff point corrected". It is not a status change, so `STATE_MACHINE` does not list it.
- 13 tests by a fresh Claude subagent while agy was out of quota (1245 pass); put back by hand. Reviewed by Fable.

### The hand back window, and "Handed back" on the timeline (scope row 71, spec 0020): `902602e` to `0080c0e`
Needs the backend's row 71.
- **Instance configuration, Offers to riders**: "Seconds a rider can hand back an order for free"
  (0 to 300; 0 switches it off), saved with the other offer settings. The backend owns the range
  and its refusal shows in the toast. The hand edited SDK models carry `handBackSeconds` both
  ways; without it in `ToJSON` a save would have dropped the value silently.
- **The timeline names `HANDED_BACK`** as "Handed back". It is not in `STATE_MACHINE` or the admin
  event menus: handing back is the rider's own step.
- Fixed after review: the offer card's toast names the hand back, one wording for 0 (`b6cf56d`).
- Tests by agy (`0080c0e`): 1022 pass; 6 checked by hand by putting their bug back.

### The co-op settings page, one save bar (scope row 87, spec 0010): `815bcc1` to `bc6ee15`
- **Seven cards** (Pricing, Matching, Offers, Rider pay, Service area, Instance, Public pages), with
  pills to jump between them, and **one save bar**: "2 unsaved changes: Base fee €2.00 → €2.50".
  Save sends only what changed, so a half typed pay value is never sent with another setting. The
  dropped rider pay policies and the public pages keep their own Save.
- Merged on 2 November after porting four settings that other rows had added to the old page:
  the hand back seconds, cancelled job pay, order history days and the dispatch number (`2d8ad04`).
  A dispatch number typed with spaces compares equal to the stored one, so it leaves the bar
  after saving.
- Tests by agy: 1082 pass at the merge; put back by hand each round. Reviewed by Fable twice
  (the page, then the port).

### SOS alerts and the SOS pages (scope row 73, spec 0022): `f511201` to `04a0be3`
Needs the backend's row 73.
- **On every page**: a red banner per open SOS within 10 s (also in a background tab, from a small
  Web Worker tick), a repeating alarm while one is active and one browser notification per new SOS,
  once "Enable SOS alerts" was clicked on that browser. When the server cannot be reached, a line
  says "No contact with the server since HH:MM. SOS alerts may be late.", so a blind page never
  looks like a quiet one.
- **`/sos`**: open incidents on top, closed ones below, paged; no count per rider anywhere.
  **`/sos/[id]`**: the trail on a map (fitted once, then followed only when the rider leaves the
  view), or the date the positions were deleted, and Close with an outcome chosen by the admin (it
  starts from the rider's own end when there is one) and an optional note.
- **Co-op settings, Instance**: "SOS location kept for (days)", 1 to 365.
- Tests by agy (`99373ed`, `d56d30d`) and, while agy was out of quota, by a fresh Claude subagent
  (`04a0be3`), which found one more bug (`69ba351`): 1232 pass; put back by hand each round.
  Reviewed by Fable (changes requested, fixed in `ca89b46`). Verified in headless Chrome.

### The arrival radius (scope row 19, spec 0021): `b28273b` to `d245fd2`
Needs the backend's row 19.
- **Co-op settings, Matching**: "Arrival radius (metres)", saved through the save bar. 0 switches
  the riders' arrival detection off, otherwise 20 to 300. The backend owns the range, and its
  refusal shows in the toast. The hand edited SDK carries it both ways.
- Tests by agy (`c3ec1be`): 1101 pass; 3 checked by hand. Reviewed by Fable (approve; one layout
  nit fixed in `d245fd2`).

### Pay when a job is cancelled, in admin (scope row 32, spec 0015): `b06157e` to `d0d0d82`
Needs the backend's row 32.
- **"Pay when a job is cancelled"** on Instance configuration: the co-op's rule, from the payout
  policy menu. A rule saved outside the menu shows as itself, not as the first option (`0dce54b`).
- **A Cancellation card** on the delivery page: who cancelled, from which status, the rider's pay,
  the restaurant's charge and the food outcome.
- **A Cancel delivery dialog** that asks who asked (the restaurant, the customer or the co-op). It
  replaces CANCELED in the generic status menu.
- Tests by agy (`d0d0d82`): 975 pass; every put the bug back check repeated by hand.

### The Dispatch panel: stop for heat and storms (scope row 29, spec 0014): `e668ef7` to `74afa45`
Needs the backend's row 29.
- **Above the deliveries list**: "Dispatch is on." or "Dispatch is stopped until 17:00 (Heat).",
  the next scheduled stop with Cancel it, and Stop now (or Restart now), Schedule a stop and
  History. It asks again every 30 seconds while the tab is visible.
- **Stop now** first shows what it will touch ("This ends 1 open offer and sends 1 delivery not yet
  picked up back to waiting"). Every time is typed and shown in Athens time.
- **History** lists the last 50 stops: reason, window, who started it and how it ended.
- Fixed after review: every scheduled stop can be cancelled, steady dialog focus (`02c1b17`).
- Tests by agy (`8f77b2f`, `8042260`): 901 pass; every put the bug back check repeated by hand.

### Add courier and Change password (scope row 16, spec 0013): `3a61471` to `63674f5`
Needs the backend's row 16: the co-op now issues every rider's login.
- **Add courier** on the couriers list: name, phone, email and a password typed twice, checked as
  you type with the backend's rules. On success the dialog shows the login email and password once
  ("Copy them now: the password cannot be shown again") and opens the rider. A refusal shows the
  backend's sentence.
- **Change password** on a rider's page says first what happens: the rider is signed out on their
  phone and set Offline, and steps still waiting on that phone are sent only when they log in again.
- The notice cannot be lost to a later error; refusals are clearer (`2b846ac`).
- Tests by agy (`f3eda17`, `005df78`): 837 pass; every put the bug back check repeated by hand.

### A restaurant's saved customers and the retention setting (scope row 26): `f54d0fd` to `f32e467`
Built on `feat/saved-customers` and fast forwarded on 26 October, together with the backend half
(the table, the routes and the daily job) and the request-web half (the restaurants' own page and
the order form's picker). Here an admin can honour a customer's request to be removed.
- **A Customers section on a restaurant's page** (spec 0005, AC-6), under its summary: the
  restaurant's saved customers, most recently used first, 20 at a time with Show more and "N of
  M", and the total in the title. The search waits 300 ms and needs 2 characters; only the latest
  search's answer is shown, and a Show more answer that arrives after a newer search is dropped.
  There is no Add: customers are the restaurant's own.
- **Edit** changes only the name, phone, floor or flat and notes; the address and its map point
  are shown read only, and the SDK's update serializer cannot send them. A phone another saved
  customer has is refused in the dialog; a customer deleted meanwhile leaves the list with "This
  customer was already deleted." An edit is not a use, so the row stays where it is. Each field
  carries the backend's own length limit.
- **Delete** asks first, naming the customer, and says the deletion is logged with your admin
  account. The backend logs each edit and delete by ids only, never a name, phone or address.
- After a dialog closes, focus goes back to the row button that opened it, or to the table when
  that row is gone. Radix's own return of focus never happened here (checked in Chrome: focus fell
  to the page after every close). `f99d231`
- **A Saved customers section on Instance configuration** (AC-7): how many months an unused
  customer is kept (whole months, 1 to 36, 12 by default). Like Offer expiry, it has its own Save
  button that sends only this setting, and "Save All Changes" never sends it. A refused value shows
  the backend's own words. The hand edited SDK carries the setting both ways.
- `key` on the card, so a search typed for one restaurant never carries over to the next.
- Reviewed by Fable and by agy; four fixes came out of it, among them the focus above and the
  stale Show more. `f99d231`
- Tests by agy: 583 pass (531 before); 40 checked by hand by putting their bug back.
  `1492d03`, `f32e467`

### The admin shell and sign in (scope row 86): `a1ff5c5`, `e2c42f4`, `d1d0049`, `2b31b18`
Built on `feat/admin-shell`, on top of rows 63 and 61, and fast forwarded into the co-op branch on
26 October. Adminweb only. The page bodies are not redesigned here (rows 87 to 91 do that); they
only moved into the new shell.
- **A sidebar from the redesign** replaces the old column of buttons you could drag wider. It
  shows the OpenCourier sign, the co-op's name from the instance settings (`details.name`, or
  "OpenCourier" until it loads or if it is empty), then three groups: "Run the day" (Overview,
  Deliveries), "People" (Couriers, Restaurants) and "Co-op" (Instance Configuration), with Sign
  Out at the bottom. The page you are on is shaded and marked `aria-current="page"`, and a
  delivery's page lights up Deliveries. The sidebar stays put while a long page scrolls. It is
  shadcn's Sidebar, cut down (no collapse to icons, no remembered state), in
  `src/admin-web-components/components/molecules/Sidebar.tsx`, filled by
  `src/components/layouts/AdminSidebar.tsx`. `a1ff5c5`, `e2c42f4`
- **Below 1024px the sidebar becomes a sheet**, so a tablet or a half screen window gives the
  table the whole width. A slim top bar holds a menu button and the co-op's name; the button
  slides the same sidebar in from the left, and picking a page closes it. The sheet also closes
  when the window widens past 1024px, and it has a description for screen readers. No page
  scrolls sideways at 768, 1024 or 1440 pixels wide. `e2c42f4`, `18a7e60`, `ff45eff`
- **Every page opens with a `PageHeader`**: its title as the one h1 on the page, an optional line
  under it, the page's action on the right (it wraps under the title on a narrow screen), and the
  browser tab title, such as "Deliveries · OpenCourier Admin". Loading and error states have an
  h1 too. A few titles changed: "Orders" is now Deliveries, "Welcome back" is now Overview, and a
  delivery's page says "Delivery" and its id. A `#` heading in Instance configuration's rules text
  now renders as an h2, so that page keeps one h1. `d1d0049`, `4df8ba6`
- **A Skip to content link** is the first thing a Tab press reaches, and it moves focus to the
  page's one `<main>`. `e2c42f4`
- **A new sign in** after the redesign's board: a card with the OpenCourier sign, "Co-op Admin",
  labelled Email and Password fields (the `Field` component request-web added in row 92) and a
  full width Sign In button. Enter signs you in, and the button shows a spinner while it works.
  A failed attempt shows a red Alert inside the card. Its words come from the HTTP status, never
  from the backend's text, and match the restaurant portal's: an empty field, a wrong email or
  password (400, 401, 403 and 404 all read "That email and password don't match", so it never
  says which accounts exist), too many tries (429), or no answer from the server. Before, every
  failure was the same toast, "Failed to login with e-mail". `2b31b18`
- **Sign Out** (was "Log out") now does what the automatic sign out on a 401 does: it forgets the
  token, then empties the API cache, and it closes any open sheet. Before, the deliveries,
  couriers and settings already fetched stayed in memory for the next person at the same
  screen. `edfe808`
- **`/login` sends an admin who is already signed in to Overview** instead of showing the sign in
  card again. `40e5e1e`
- **Removed**, since nothing used them any more: `Nav.tsx` (with the last `dark:` classes in the
  app, which did nothing), the `Resizable` atom, the `useScreenSize` hook, the
  `react-resizable-panels` package (`yarn.lock` lost only its entry), the old `react-hook-form`
  login form with its zod schemas and types, and `chatToken` in the auth slice, which the login
  reply never contained (its line was one of the standing type errors). `e2c42f4`, `2b31b18`,
  `e27c81d`
- The logo is a plain `<img>`, because `next/image` on this Next version made React log an error
  on every page.
- Reviewed by Sonnet; five fixes came out of it (Sign Out, the sheet closing on a wider window and
  its description, `chatToken`, the markdown h1), and one more came from the live check (`/login`).
  `edfe808` to `40e5e1e`
- Tests by agy: 529 pass (475 before). They cover the sidebar, the page header, the skip link,
  the sheet, sign in and its error words, `Field` and the review fixes. The three old
  `DefaultLayout` tests of the resizable panel sizes were rewritten for the new shell. `90cb75a`,
  `d7598d7`, `1f4e997`
- **Still open**: the old style back links above the titles on a delivery and a restaurant, and
  Instance configuration's grey Back button, stay until rows 88, 91 and 87 replace them. The
  sheet's backdrop is the Sheet atom's blurred white, not the design system's `overlay` token. At
  768px the deliveries table squeezes its columns (row 88).

### Offer expiry settings and the Offer column (scope row 61): `5b462d5`, `09a4922`, `8af6b88`, `3e4783f`, `f32e18f`
Built on `feat/offer-expiry`, on top of row 63, and merged on 26 October together with the
backend and mobile halves of row 61, which add the settings and events it shows.
- **An "Offers to riders" section on Instance configuration** (spec 0002, AC-10): Offer expiry
  (Off or On, off by default), the offer time in whole seconds (20 to 300) and the retry time
  for "no rider free". It has its own Save button that sends only those three settings; "Save
  All Changes" never sends them. A refusal shows the backend's own words, the same honest
  saves as rows 50 and 55. The switch, both boxes and the button stay disabled until the
  current values have loaded. `09a4922`, `b8c8c78`
- **An Offer column on the deliveries list** (AC-11): "Ana P., 2 min" while a rider holds the
  offer, "No rider free, 4 min" while nobody does, empty otherwise. While a delivery is
  looking for a rider, the Courier column shows a dash instead of repeating it. `3e4783f`, `d622ea6`
- **On a delivery's page**: the same line with the rider's full name, and an Offer card listing
  who, offered at and offer ends, to the second. Once an open offer is more than 33 s past its
  deadline (the server's 3 s grace plus one refresh), the card says "Overdue since", the sign
  that the expiry job did not run. The line and the assign control show only while nobody has
  accepted. `f32e18f`, `a2767c5`, `25892aa`, `0a95c06`
- **The timeline names the offered rider** on `OFFERED` and `OFFER_EXPIRED` and shows the actor
  and source in words ("System · OpenCourier"). Adminweb's enum copy gains `OFFERED`,
  `OFFER_EXPIRED`, `NO_COURIER_AVAILABLE` and the `SYSTEM` actor, but the three events stay out
  of `STATE_MACHINE`, so the admin "Trigger event" menu never offers them. `8af6b88`, `f32e18f`
- The list, a delivery and its timeline refresh every 30 s, paused while the browser tab is
  hidden (`usePageVisible`; this repo's RTK 1.9.7 has no built in option for it). `3e4783f`, `c8b5cdc`
- The hand edited SDK carries the three settings both ways, the delivery's offer fields
  (`offeredAt`, `offerExpiresAt`, `matchedCourierName`, `waitingForCourierSince`) and `courierId`
  on an event. A delivery with an undefined date no longer crashes its serialiser. `5b462d5`, `e2981b8`
- Nothing counts or scores expired offers per rider (value 5): a rider is named only for the
  offer they hold now, or on one delivery's timeline. A test guard scans the SDK models and the
  frontend source (`api`, `modules`, `pages`, `components`, `utils`) for any such count.
- Reviewed by Sonnet and by agy; seven fixes came out of it, among them "Unknown rider" shown
  whole instead of "Unknown r.". `95cd7cc` to `0a95c06`
- Tests by agy: 475 pass (393 before, when 6 of them failed). `e23b6ee`, `f44a7d7`, `d271270`

### The OpenCourier design system (scope row 63): `7347352`, `426839d`
- **The colours and corner radius come from the co-op's design system**
  (`opencourier-design-system/tokens/tokens.json`): the `:root` theme in `globals.css` and
  the Tailwind preset in `src/tailwind-config/admin.tailwind.config.ts`. Light theme only,
  still Tailwind 3.
- **Button, Badge and Alert have the OpenCourier variants.** Button gains `success` and
  `warning` and the sizes `xl`, `offer` and `icon-xl`; Badge and Alert gain `success`,
  `warning` and `info`.
- **New `StatusBadge`, `DetailList` and `Spinner`** in
  `src/admin-web-components/components/atoms/`. The deliveries list, a delivery's page, its
  status page and the couriers list show every status through `StatusBadge`, with one
  readable name per status (the names live in `STATUS_TO_HUMAN` and
  `COURIER_STATUS_TO_HUMAN` in `src/shared-types`, so the badge and the event timeline agree)
  and no raw enum text. Status badges do not change colour on hover. A restaurant's facts
  render through `DetailList`. The old outline `StatusBadge` and `CourierStatusBadge` are gone.
- **Icons come from Phosphor** (`@phosphor-icons/react` 2.1.10, the same as request-web)
  instead of `lucide-react`. Icons are hidden from screen readers by default; the spinner
  speaks, and the toast close button is named "Close".
- **Dates read day first on the 24 hour clock**, for example "30/09/2026, 23:25".
- Tests: 53 by agy for the foundation, then the review fixes' tests (`095328e`, `172af49`).
  They check the theme against `tokens.json` (skipped when the design system folder is not
  beside this repo), every status label, that no lucide import comes back, and the clock.

### Base fee and price breakdown (scope row 51): `a618c97`, `87313d5`, `0061662`
- **A "Base Fee Per Delivery" field on Instance configuration**, in whole cents, with a live
  description such as "€2.00 per delivery, paid to the rider in full on top of the distance
  part". It has its own Save button and sends only `{ quoteBaseFee }`; "Save All Changes"
  never includes it, so an empty or half typed box can't be saved by accident. `a618c97`
  - `0` saves and reads back as `0`. A negative, a fraction or an empty box shows an error
    and disables Save. It uses the same parser as the quote rate, so the two fields can't
    drift apart.
  - A missing base fee (the backend sends `null` for a bad stored value) shows an empty box
    with Save disabled, never `0`, so one click can't save a base fee nobody chose. `0061662`
- **A price breakdown on each delivery's page**: base fee, distance fee, rider pay, co-op fee
  with its %, and customer total, so members can audit a delivery's pay without the database.
  Amounts not written yet show a dash, with a note that they are set when the delivery is
  first offered to a rider. `a618c97`
- The checked in admin SDK models carry `quoteBaseFee`, and `baseFee`, `distanceFee` and
  `feePercentage` on the delivery. `a618c97`
- Tests by agy cover the field, its refusals, the exact save payload, "Save All Changes"
  leaving it out, and the breakdown. `87313d5`, `0061662`

### Editable pay settings on Instance configuration (scope row 4): `83d0786`, `a96573e`
- **The quote rate per kilometre and the reassignment payout menu can now be changed from
  admin.** The backend already accepted them, but adminweb never showed them, so they could
  only be changed in the database. `83d0786`
  - The checked in admin SDK builds each request from a fixed list of fields, and all three
    were missing from it. A form field alone would have said "saved" and sent nothing, so
    both SDK models now carry them.
  - Quote rate: a number box with a live preview, such as "€1.50 per kilometre of travel".
    Only whole cents, zero or more, are accepted. An empty box, a negative number or a
    fraction (like `1.50` typed as euros, which would cut every quote by about 99%) shows an
    error and cannot be saved.
  - Payout menu: its own editor (add, remove and rename policies, set each percentage, pick
    the default) with its own Save button. The backend rejects the whole menu when the
    default is not one of its policies, so a typo there cannot block saving anything else.
- **The quote rate has its own Save button.** "Save All Changes" stays disabled while any
  required field is empty (on the dev instance, the logo URL), which locked a pay setting
  behind a branding field. The new button sends only the rate; "Save All Changes" still
  includes it too. `a96573e`
- **A coverage test** reads every setting from the backend's `InstanceConfigSettingsInput`
  and fails if the SDK drops one or the page never mentions it, so the next backend setting
  cannot land without an admin field. It needs the backend checked out beside adminweb, and
  fails rather than skips without it. `83d0786`

### Restaurants screen and courier reassignment (Unit 5) — `43ff011`
- **Restaurants page**: list, create and edit restaurants, set the one fixed pickup
  address, and rotate the login. A new password is shown once, behind an explicit
  acknowledge step, because the API never returns it again.
- **Reassign-courier dialog**: a Radix dialog rather than `window.confirm`, so it can show
  an amount and be tested with browser automation.
  - The payout menu and its default are read from the member-voted `Config` when the
    dialog opens. There is no free-text amount.
  - Before submitting, the dialog shows the exact amount the dropped rider will receive,
    in the delivery's currency, computed the same way the server computes it.
  - `REASSIGNED` is deliberately **not** in the generic "Trigger event" menu. That path
    would move the delivery without writing a compensation row.

### Delivery event timeline (Unit 6) — `d39a803`
- The delivery page now shows the delivery's real recorded `DeliveryEvent` history from the
  backend. It replaces a per-browser receipt card that disappeared on reload.
- Failed transitions are shown, tinted and badged, not hidden.
- Failed rows show no status arrow. The backend used to store those statuses reversed (since
  fixed in backend `2595d68`).
- A footnote explains that events the state machine rejects outright are never recorded.
- Submitting a reassignment refreshes the timeline.

### OSRM labels — `24d7825`
- The OSRM distance and duration options on Instance configuration now have labels (they
  were blank). Added to the local enums and the checked-in admin SDK.
- A coupling test fails if any option the API can return has no label.
- This only adds labels. The live instance is not switched to OSRM.

### Testing and linting
- Added Jest and React Testing Library via `next/jest` (run with
  `node node_modules/.bin/jest`). `9e43976`
- **`yarn lint` works for the first time.** It extended a non-existent
  `eslint-config-opencourier` left over from the upstream monorepo. The config is now inline
  and matches the backend's. `7eeed9d`

---

## Fixed

- **The delivery status page builds and works again** (scope row 93). It and `/chat` imported
  `@/modules/orders`, which never existed here, so neither page built. The status page now
  uses the deliveries module and the `deliveryId` from its own route. It sends a `courierId`
  with `ACCEPTED`, as the backend requires, and both admin event menus leave `ACCEPTED` out
  while a delivery has no rider. After a change it reports the status the server answered
  with, says "Nothing changed" when the event had no transition, and shows the backend's own
  reason when it was refused. The event list and the `courierId` rule are shared with the
  delivery page's Trigger event menu in `modules/deliveries/utils/adminEvents.ts`.
  `71accd9`, `3f7cb4f`, `e65f396`; tests `840d7e9`, `f8a082b`
- **Every save on Instance configuration now reports a refusal** (scope row 50). The privacy
  policy, terms of service, rules and description editors, and the two registry saves, showed
  "saved" even when the backend refused the change, because they never called `.unwrap()`. They
  now show the error toast, the four text editors show the backend's own reason (with the old
  generic line only as a fallback), and a refused text save keeps the editor open so nothing
  typed is lost. All 10 saves on the page now unwrap. `46024bf`
- **The payout policy editor shows the name that will be stored.** Save upper cases a policy
  name and turns spaces into underscores, while the box kept showing what was typed. A row now
  shows "Will be saved as `HALF_COMP`" whenever the two differ. `46024bf`
- **Tests for both** (19 new, written by agy from the row, each checked to fail with its bug put
  back). `12e8d82`
- **"Save All Changes" is no longer blocked by an empty logo or websocket URL, and says why it
  is off** (scope row 55). It required both only because the dropped instance registry needed
  them, so on dev, where the logo is empty, the number settings could not be saved from it.
  Both fields stay editable (the courier app and the backend's public metadata read them, and
  cope with an empty value) and still block when they hold a bad URL. Save All now requires
  Name, URL, Operating Region and Default Dietary Restrictions, and when it is off a list under
  it names every reason, announced to screen readers through a `role="status"` region.
  `662cfd4`, `808a33b`
- **Tests for it** (13 new, written by agy from the row's Done when, each checked by hand to
  fail with its bug put back). `6dfe959`

- **Instance configuration no longer invents zeros** (scope row 49). A setting that was
  never stored loaded as `0`, and clearing a number box made it `0` (`Number("")` is `0`).
  Once the backend started keeping zeros, "Save All Changes" would have saved those as real
  votes. An empty box now means "no value": it is sent as empty, and the backend refuses it
  with a message naming the setting. `f3c591e`
- **A refused "Save All Changes" shows the backend's reason**, for example "maxAssignmentDistance
  cannot be 0: the matcher reads 0 as "no limit" …", instead of "Failed to save instance
  configuration". `f3c591e`
- **The coverage test now catches a missing field.** It used to pass as long as a setting's
  name appeared anywhere in the page, even in a comment. It now needs an input wired to the
  setting's value, keeps a written list of the settings that deliberately have no field, and
  is skipped with a loud warning (instead of failing the whole suite) when the backend
  checkout is not beside adminweb. `f3c591e`, `0b51f35`, `34ea279`

- **"Save All Changes" no longer reports success when the save fails.** The API call returns
  its error instead of throwing, so the page showed "saved successfully" either way. It now
  shows the failure. `83d0786`
- **Accepting a delivery from the admin UI now sends `courierId`**, so the delivery
  advances instead of being re-offered. This is the client half of backend `2f47613`.
  `82513f1`
- **Money shows in the delivery's own currency.** Every amount used to get a hard-coded `$`,
  so a Greek EUR delivery showed as `$112.04`. There is now one shared `formatMoney`
  helper; when the currency code is missing it shows no symbol rather than guessing.
  `12e07e0`
- **Unset delivery dates no longer show "January 1, 1970".** The generated SDK turns `null`
  into the Unix epoch; the new `formatOptionalDate` treats that as "not set". `cc1132a`
- **Pickup-address form bugs** (`4ed65b0`):
  - The Country dropdown showed "GR" but held `''`, so saving failed with "Country code is
    required".
  - Creating a restaurant with no address failed with four errors about fields the admin
    never touched.
- **Operating region was typed as always-`null`**, which made TypeScript and lint treat
  three load-bearing guards as dead code. One of them stops a save from wiping the region.
  Also: `normalizeRegionForPostGIS` now handles the bare `Feature[]` the map produces,
  instead of passing it to the registry unchanged. `aa176d2`
- **Redux dev checks no longer flood the console.** The RTK Query cache (which holds `Date`
  objects from the SDK) is excluded from serializability checks. It is never persisted.
  `f07380a`
- **The two console errors every page logged are gone** (`3753933`):
  - Resizable panel sizes were given in pixels where the library expects percentages.
  - Pagination rendered an `<li>` inside another `<li>`.

## Changed — code quality

- Lint: 74 → 47. Removed unused imports and variables, shadowed names, and stray `async`
  keywords. `6f27c95`
- Lint: 43 → 2. Went through all 36 `no-unnecessary-condition` hits one by one. Where a
  guard was real, the type was fixed instead. Where it was dead, it was removed. Jest
  polyfills moved to `jest.setup.js`. `4d259ee`
- Typecheck errors: 126 → 110. None of these changes added new errors.

## Removed

- **The unreachable merchants admin code** (scope row 5): the merchants, merchant groups and
  merchant organizations modules, their three layouts, the timezone combobox, four admin
  components only they used, the Merchant and Catalog cache tags, and the timezone list and
  weekday map they left behind. Nothing under `src/pages` reached any of it. 42 plus 4 files,
  about 3,800 lines. Typecheck went from 110 to 48 errors, and lint from 2 warnings to 0.
  `cc89127`, `a861d84`
- **upstream's Twilio order chat** (scope row 93). There was no backend behind it, so `/chat`
  is now a plain Messages page that says it is not available yet; the chat module, its
  conversation route and `useChat` went, with the dead refund form types. `71accd9`
- **`lucide-react`** (scope row 63), three unreachable components that still imported it
  (`Actions.tsx`, `card-list-actions.tsx`, `country-combobox.tsx`), and two Tailwind configs
  nothing loaded. `7347352`
- **The instance registry's controls on Instance configuration** (scope row 55): the "Register
  Instance" button and view, the register and unregister calls, and the registry list. The
  co-op runs one instance, so the registry is dropped. The page no longer reads or sends
  `registeredRegistries`; the backend still stores it, untouched. Two modules only the
  registry used went with it: `src/api/userApi.ts` (the user count) and
  `src/utils/geoJsonUtils.ts` (`normalizeRegionForPostGIS`), with its tests. `662cfd4`
- **The "Default Minimum Courier Pay" field**, and the setting from the SDK models, shared
  types and "Save All Changes". The backend no longer has a pay floor; the base fee replaces
  it. The compensation type's description now says the rider is paid the base fee plus the
  distance fee. `a618c97`
- `package-lock.json` (this repo uses Yarn 1). `82513f1`
- Dead Stripe transfer and refund UIs. They were unreachable, didn't compile, and
  hard-coded `$`. `7153ca0`
- `parsePrice`, an unused helper that hard-coded `$`. `bd8e816`
- Cart modifier helpers, the last hard-coded `$` in any of the five repos. `2084005`
- A vestigial `src/ui-shared-utils/.eslintrc.js`. `7eeed9d`

## Housekeeping

- Ignored pipeline artifacts (`.aiflow/`, `plan.md`) and `.eslintcache`. `eb59e33`,
  `7eeed9d`
- `.run-dev.sh`, a local helper that pins Node 20. It contains an absolute home path, so it
  is only useful on the author's machine. `82513f1`
- `AGENTS.md`, context for AI coding tools that points at the co-op workspace rulebook, and a
  `CLAUDE.md` that imports it. Since `8dcfa81` it names the skill workflow rather than
  `aiflow.sh`.

---

## Known open items

- On deliveries priced before row 51, the breakdown's "Rider pay (base fee + distance fee)"
  does not add up: base 0 plus the old price, next to the old pay (which included the old
  floor). The spec accepts this for old dev data.
- 36 typecheck errors predate this fork.
- The checked-in admin SDK misreports nullability. Treat it with care.
- After any save on Instance configuration, the whole form reloads from the server, so unsaved
  edits in other fields are lost. Both the payout menu and quote rate Save buttons do this.
- "Save All Changes" logs the whole config to the browser console when it succeeds
  (`console.log(config, computedURLs)`, from upstream).
- Button `success` and `warning`, Badge `info` and every `Alert` exist and are tested, but no
  page uses them yet. The redesign rows give them their first uses.
- `Nav.tsx` and the login page still carry `dark:` classes from upstream. They do nothing,
  because nothing turns dark mode on; the redesign rows clear them.
- Money still reads "€12.00" in the US style; dates already use the Greek order.
- The Offer column and card count minutes with the browser's clock against the server's
  times; the admin API sends no server time, so a browser clock that is off moves them.

Scope row 11 (split at pickup, spec 0047, GA) was built on the branch `feat/split-at-pickup` and merged in on 21 November. Split requests (sidebar, under Dispatch) lists the open requests oldest first: restaurant, rider, the proposed boxes, the minutes waited and when the rider may leave, with Confirm, Change boxes (2 to 4, a size each) and It fits with an optional sentence; a 409 shows the server's sentence. The sidebar count is red, asked every 15 s even in a background tab, and plays the chat's quiet sound when it rises. Settings gains the answer time. The Charges pages, the Greek statement and its CSV word a `SPLIT_LEG` line ("Extra rider: the order didn't fit the size it was sent as") and a split wait ("Waiting while dispatch split the order"), in English and Greek; the CSV's minutes column stays empty for a split wait (`ab67c71`, `3170f22`, review fixes `8f706b2`; tests by a Fable subagent while agy was out of quota, `48cf374`, `043e6dd`). Owes a cross family review (`/crosscheck review`) once agy is back.

Scope row 80 (stacked orders, spec 0048, GA) was built on the branch `feat/stacked-orders` and merged in on 22 November. Instance configuration gains a Two orders card: the switch "Two orders offered together" (off by default), "When two orders may go together" ("Only when no free rider is a good fit" or "Whenever the two orders fit") and "Most minutes a pair may delay a customer" (0 to 30, default 10), and the save bar names the policy in words. Each order in a stack is still paid its own full fee. The dispatch board's unanswered offer row of a pair says "Two orders together, with" the other order's reference and short id, and a delivery's page has a "Two orders together" card with the other order, the stops while the pair holds and each customer's extra wait (`38db482`, `6e2af84`, Fable review fix `04086cb`, agy review fixes `1188c06`, `b8bdccf`; tests by agy, `9b2ea54`, `3c8bfb1`, `41c1096`). Reviewed by Fable and by agy; every finding was ruled and the ones that held were fixed. Checked in a real browser.

Scope row 81 (mid job add on offers, spec 0048, GA) was built on the branch `feat/add-on-offers` and merged in on 22 November. Instance configuration's Two orders card gains the switch "One more order offered while on a job" (off by default) and "When one more order may be offered" ("Before the rider picks up the first order", "Any time before the first drop off" or "Only at the same restaurant, before the pickup"); its help says each add on is paid in full from its own quote, that the offer always ends after the offer seconds even with Offer expiry off, and that a rider carrying food gets it calmly with twice the time. The dispatch board's offer row says "One more order on the way, with the job", a delivery's page shows "One more order on the way" or "One more order added" with the km and minutes it adds, and the offer reasons card says whether a free rider was passed over (`129f723`, Fable review fixes `76e502d` to `ae1ad36`, agy review fixes `50b841f`, `7249fcf`; tests by agy, `8b4620d`, `9acd82a`, `eeffb79`). Reviewed by Fable and by agy; every finding was ruled and the ones that held were fixed. Checked in a real browser.

Scope row 148 (each rider is skipped for exactly the co-op's time, GA) was merged in on 24 November with its backend half. The backend now keeps each rider's own end time on a delivery's skip list, so the skip time help on Instance configuration no longer says "at least" or that each new skip starts the time again; it says the time is counted for each rider on their own, in English and Greek (`6b96e1d`; tests by agy, `66780ee`). Reviewed by Fable.

Scope row 149 (the job records when its add on leaves, GA) and row 152 (a partner edit on an ended or carried order) need only the server's new words here: `ADD_ON_LEFT` joins the event type copy (recorded by the backend only) with the label "Added order taken off" / "Αφαιρέθηκε η πρόσθετη παραγγελία" and its sentence copied word for word (`cbdace6`), and the two refusals `PARTNER_EDIT_ORDER_ENDED` and `PARTNER_EDIT_POINT_HELD` are copied into both server template files (`ad4ad69`). Every copied sentence was compared with the backend's by script. Reviewed by Fable.

Scope row 160 (a restaurant's tip change is on the record, GA), the admin part, was built on the branch `feat/tip-change-event` and merged in on 25 November with its backend half. The new event type `TIP_CHANGED` joins the enum copy with the label "Tip changed" / "Άλλαξε το φιλοδώρημα", and its sentence `TIP_CHANGED_BY_RESTAURANT` is copied word for word, so the delivery page reads "Tip changed by the restaurant from 0 to 150 EUR (cents)" / "Το κατάστημα άλλαξε το φιλοδώρημα από 0,00 € σε 1,50 €" (`311b4be`). Seen on dev in both languages. Suite: 3499 pass.

Scope row 161 (the partner edit's status check is a conditional write) needed only the server's new refusal here: `PARTNER_EDIT_CHANGED` is copied word for word into both server template files (`7476af5`, merged in on 25 November). Compared with the backend's by script; translation tests pass (56).

Scope row 162 (a key switched off by a reset is shown to admins), the admin part, was built on the branch `feat/reset-key-note` and merged in on 25 November with its backend half. With no key and the reset's note set, the restaurant page's API key card reads "No API key. The restaurant's own password reset removed it on 25/11/2026, 16:47." / "Χωρίς κλειδί API. Αφαιρέθηκε με την επαναφορά κωδικού του ίδιου του καταστήματος, …", the date on Athens time; a key's own date always wins (`0660d13`; the key check made consistent in `70723a9`). The SDK model reads the new field (hand edited). Tests by agy (`889b8d9`, 3514 pass; five put backs by hand), seen on dev in both languages, reviewed by Fable.

Scope row 163 (every copied server sentence is checked against the backend) is tests only, written by agy on the branch `test/server-copies-checked` and merged in on 25 November. `src/i18n/translations.test.ts` loads the backend's `en.ts`, `el.ts` and `event-messages.ts` from the sibling folder and compares every server group, English and Greek, and both event code lists, both ways and word for word, so a copy that drifts from the backend fails the suite (`0607fa0`, follow up `9b63118`). It compares with whatever the backend folder has checked out. With no backend folder beside the repo it skips with a warning; `REQUIRE_BACKEND=1` turns that into a failure; a backend with a file missing fails, naming it. 3538 pass; every put back repeated by hand; reviewed by Fable.

Scope row 170 (adminweb's other copied backend types are checked against the backend) was written on the branch `test/shared-types-checked` and merged in on 26 November, in the unattended run. `src/shared-types/backend-types.test.ts` (tests by agy) loads the backend's `src/shared-types/` and Prisma enums from the sibling folder and compares every copied enum, constant, label map and the order status table (`STATE_MACHINE`, every transition and its target) both ways; a guard walks every runtime export of both folders and fails on one that is neither compared nor named with a reason. It skips with a warning only when the backend folder is absent (`REQUIRE_BACKEND=1` makes that a failure). It found five copies that had drifted, now copied from the backend (`509e11f`): `RETURNED_TO_WAITING`, the five other country codes, eleven notification types, fifty settings keys, and the development pricing label, which now carries the backend's "randomises courier pay" warning. Two label maps differ on purpose (`STATUS_TO_HUMAN`, `COURIER_STATUS_TO_HUMAN`; AGENTS.md). Follow ups `71bfba9`, `01baade`, `cf33a1a`, `a66ab7e`; 3590 pass; typecheck at the base's 34; put backs by hand; reviewed and reread by Fable. Found, not fixed (Deferred, needs a decision): the admin menu's "arrived at pickup", "on the way", "arrived at drop off" and "fulfilled" steps reach no case in the backend's admin path, so they do nothing.

Scope row 176 (the admin menu offers only the steps the backend handles) was built on the branch `fix/admin-menu-handled-steps` and merged in on 26 November, in the unattended run (operator decision that day: remove them). The delivery page's "Change status" menu and the status page offered "arrived at pickup", "on the way", "arrived at drop off" and "fulfilled", but the backend's admin path (`submitDeliveryEvent`) has no case for them: it logged "Unknown status" and answered as if it worked, so nothing happened. `adminEventsForStatus` now offers an event only when it is on `ADMIN_PATH_EVENTS`, one per case in that `switch`, so a new event can never appear as a dead button (decision 176.1); `FULFILLED` also left the `STATE_MACHINE` copy, which the backend's table never had (`5c16072`, comments `9f12889`). Tests by agy (`4269ab5`, `f8dcfe8`): no removed step from any status, every offered step on the list, the list compared with the backend's `case`s, the rendered menu; put backs by hand. Seen headless on dev: a dispatched order offers only "Picked up". Reviewed by Fable. Left for a decision (Deferred): from "picked up" an admin has no forward step, and `REJECTED` from the menu half works.

Scope row 172 (a single order left taken but not accepted is completed or given back) needed only the server's new sentences here, copied word for word on the branch `fix/claimed-single-swept` and merged in on 26 November: `ACCEPTED_ALONE_BY_SWEEP`, `ACCEPT_GIVEN_BACK` and its reasons (`enum.acceptGivenBackReason`), in English and Greek. Row 163's test compares them with the backend's.

Scope row 173 (the settings page warns about random prices) was built on the branch `fix/random-prices-warning` and merged in on 26 November, in the unattended run. The settings page's label for the `CUSTOM` pricing mode read "Custom implementation, random distance (For development)", without the backend's warning that it randomises courier pay; it now carries that warning in English and Greek (`8cf4046`). Fable's review found the geo calculation's `RANDOM` mode does the same through the per km fee, so its label warns too (`f8da450`, decision 173.1). Tests by agy (`392bfac` and a follow up) pin both labels in both languages; seen headless on dev. The backend half (a test whose quote expired in a slow run) is in the backend's CHANGELOG history (`43cce48`).

Scope row 175 (adminweb's hand mirrors of backend lists are checked) is tests only, written by agy on the branch `test/hand-mirrors-checked` and merged in on 26 November. `src/modules/deliveries/utils/cancellationDisplay.mirrors.test.ts` reads the hand copied values with the TypeScript compiler API (who cancelled, the picked up and ongoing status lists in `cancellationDisplay.ts`, the reassign dialog's ongoing list, the cancel dialog's choices, the cancelledBy labels, and the food outcome labels) and compares each with the backend's, both ways, with row 170's rules; a reader that cannot find its constant fails, naming it. No difference found. Reviewed by Fable. Other hand mirrors (the two order and add on settings first) are on the Deferred list.

Scope row 179 (one true label for the STATIC matcher) was built on the branch `fix/static-matcher-label` and merged in on 26 November, in the unattended run. adminweb named the `STATIC` matcher twice, and the two disagreed: the enum label said "Static courier id (For development)" and the settings card said the admin assigns each delivery by hand (the override). The backend's `StaticCourierMatcherService` offers every delivery to one rider id hard coded in the class, so the card was false. It is now "Fixed test courier" / "Διανομέας δοκιμών" in the enum label, the card title, the add on help and the offer reason on a delivery, and the card says every delivery is offered to one test rider set in the code, free or not, testing only (`ab9a760`, decisions 179.1 and 179.2; review fixes `4cfc9f2`: "courier" like its neighbours on the card, decision 179.4, the offer reason's line under the heading, the Greek "προτείνεται σε", the name in quotes in the add on help). `src/shared-types/courier-matching.ts` keeps the backend's own label, since row 170's check compares it with the backend. Tests by agy (`437e228`): the enum label and card title are one name in both languages, and the card fails if it says "by hand" or "override" again; put backs by hand. Seen headless on dev: the settings page hydrates. Reviewed by Fable. The backend's rider facing text still calls STATIC choosing by hand (Deferred).

Scope row 192 (the SDK's ten hand copied unions are checked against the backend) was built on the branch `fix/sdk-union-mirrors` and merged in on 3 December, in the unattended run. `src/test-utils/handMirrors.test.ts` now compares ten more unions of the hand edited SDK with the backend, both ways and under the same skip rules as rows 175 and 181: eight with their Prisma enums, and `ChatPartyKind` and `SosIncidentState` with the unions the backend keeps in its own source (a new `backendFile` source, with a backend side negative test). The check found one drift: `TimeWorkedChangeCause` lacked `DEACTIVATED` (the backend's cause since spec 0051), so a rider's time worked card showed the raw code; it now has its words in both languages, pinned by `labels` (`55bfbae`, review fixes `429a88e`). Written by the builder, as the row is a test row (decision run.2); put backs by hand.

Scope row 187 (the PartnerUnbilledLine test builds its month from a fixed clock) was merged in on 3 December. The test expected `2026-11` against the real clock, so three tests failed on every branch from 1 December; it now fixes the clock at 15 November 2026, noon UTC (`d0356d2`). Checked with "today" in March 2027 and with the fixed clock removed.

Scope row 188 (a split that keeps an assumed size is on the record, spec 0059) needed the server's new sentence `BOX_SIZE_CONFIRMED_BY_SPLIT` in both languages and in the `event-messages` copy, on the branch `fix/split-confirms-assumed-size`, merged in on 2 December (`879cfb7`; render test by agy `1a977ff`). The existing label "Box size confirmed" shows it. The copy tests fail with the sentence removed or a word changed (checked by hand).

Scope row 186 (Withdraw offer, spec 0058) was built on the branch `feat/withdraw-offer` and merged in on 1 December, in the unattended run. The delivery page shows Withdraw offer beside the offer summary while an offer is open: the dialog captures the rider and offer time it showed when opened, takes an optional reason, names a stack partner that stays offered alone, words a refusal from its code (and then keeps Withdraw off), and stays mounted while open. `OFFER_WITHDRAWN` is in the enum and event union only (a platform event, never `STATE_MACHINE` or `ADMIN_PATH_EVENTS`), with its sentences, `OFFER_NOT_OPEN`, the timeline label and the hand edited SDK's `withdrawOffer` (`d1cd912`, `3e3f661`). Tests by agy (`67dce8f`, `7d815ac`), including the parity allowlist line; put backs by hand. Checked in the browser: a stuck hand offer withdrawn from the dialog, then offered to another rider at once.

Scope row 184 (confirming an assumed size, spec 0057) needed the new event type `BOX_SIZE_CONFIRMED` in the enum copy, its sentence word for word, and the timeline label "Box size confirmed" / "Επιβεβαίωση μεγέθους κουτιού", on the branch `feat/confirm-assumed-size`, merged in on 1 December (`d25b873`). The copy tests fail with any of them removed (checked by hand).

Scope row 182 (an admin finishes a picked up delivery for the rider, spec 0055) was built on the branch `feat/admin-finish-for-rider` and merged in on 1 December, in the unattended run. The delivery page shows Mark delivered for the rider in the picked up statuses: the dialog lists the proof rules as a reminder, requires a reason, takes the delivery time in Athens time (an untouched field sends the exact moment it opened), and sets the rider Offline by default; every refusal is worded from its code, and the dialog stays open with it. `DROPPED_OFF` left the Trigger event menu; the state machine copy, the sentences, the notification type and the hand edited SDK (`finishForRider`, `riderSetOffline` on `ApiError`) follow the backend (`c17e79a`, review fixes `36986f3`, `8f8ba98`, `94acd65`). Tests by agy (`6f3dc9b`, `af5939c`); put backs by hand. Checked in the browser: a fixture delivery finished from the dialog, the record and the Offline step confirmed. Reviewed by Fable (changes requested, fixed).

Scope row 183 (REJECTED leaves the admin menu, spec 0056) was built on the branch `fix/admin-rejected-refused` and merged in on 1 December, in the unattended run. `REJECTED` left `ADMIN_PATH_EVENTS`, so neither the delivery page's Change status menu nor the status page offers it; the backend's admin route now refuses it with 400 `ADMIN_REJECTED_REFUSED`, whose sentence is copied into `server.ts` in both languages (`6a5875b`, review fixes `071ed02`, `19bb7f7`). The row 176 parity pin leaves out both backend cases that only refuse (`REASSIGNED`, `REJECTED`). Riders' declines still show on the timeline. Tests by agy (`c35143d`): `REJECTED` is never offered in any status, and the refusal reads in the admin's language on both menus; put backs by hand. Checked in the browser: the menu on a waiting delivery offers only Dispatched and Accepted. Reviewed by Fable (approve with nits).

Scope row 181 (the other hand mirrors are checked) is tests only, written on the branch `test/other-hand-mirrors-checked` and merged in on 26 November, in the unattended run. The four copy checks (rows 163, 170, 175, 176) now share one helper module, `src/test-utils/backendCopies.ts`, so one ruling on the skip rules reaches them all; its skip rule tests are in `backendCopies.test.ts` (decisions 181.1 and 181.6). `src/test-utils/handMirrors.test.ts` compares 19 hand copies with the backend as sets, both ways: the two order and add on settings (against `stacking.ts`), box sizes, product report kinds, SOS outcomes, both complaint filters, review answers, the chat senders that sound (with `DISPATCH` and `SYSTEM` named as left out), and the hand edited SDK unions for them, with English and Greek words for every copied value where the screen shows words. `NOT_COMPARED` no longer calls the two settings uncopied; `COMPARED_ELSEWHERE` names the file that compares each, with a guard that the file exists and mentions it. The review answers in `AnswerReviewDialog.tsx` are named `REVIEW_OUTCOMES` so the test can read them (`a858b12`). No copy disagreed. Tests by agy (`a3123c3`): a value changed, removed or added on either side fails; put backs by hand for all nine backend enums. Reviewed by Fable; fixes `95f957d`: the guard says "mentions", `DEFAULT_BACKEND_DIR` is tested against a folder found another way, one copy of each test. Ten SDK unions nothing compares yet are on the Deferred list.

Scope row 193 (the English split size line names the size) needed the server's reworded sentence `BOX_SIZE_SET_BY_SPLIT` (the two sizes as size words, not the raw codes), copied word for word on the branch `fix/split-size-line-words` and merged in on 3 December, in the unattended run (`5aecef6`). The copy test compares it with the backend's and fails with the old line (checked by hand in adminweb).

Scope row 209 (a phone that died is not matched at its old position, spec 0066, GA), adminweb half, was built on the branch `feat/stale-position` and merged in on 4 December, in the unattended run. Instance configuration gains the co-op's position age (`positionMaxAgeMinutes`, 0 to switch it off, else 5 to 60, with its help sentence; the SDK models hand edited). The offer reason card and the timeline under a "no rider free" row show "No recent position: N riders in range left out" («Χωρίς πρόσφατη θέση: N διανομείς εντός εμβέλειας παραλείφθηκαν») when the backend counted any: a count, never who (value 5). The enum copy gained the backend's `DISPATCH_STOP_CHANGED` (row 207) and `COURIER_STATUS_CHANGED` (`88037d6`, review fixes `14ccadf`; tests by agy, 3895 pass). Reviewed by Fable (approve with nits). Checked in headless Chrome: the setting on the Matching card, both count lines on a delivery from the live check, both pages hydrated.

Scope row 221 (the Dispatch board counts as free only riders matching can reach, from the test round), adminweb half, was built on the branch `fix/board-free-reachable` and merged in on 11 December, after the backend half. The riders card adds "N χωρίς πρόσφατη θέση" / "N with no recent position" to its line when the backend's new `noPosition` is above 0; the hand edited SDK type takes it as optional, so the card still draws against an older backend (`1f9aadd`; tests by agy `78a067b`, 3901 pass). Reviewed by Fable with the backend half (approve with nits).

Scope row 220 (a stuck offer is visible and can be cleared; spec 0069): the Withdraw dialog loads the delivery itself from the board or a rider's page, never withdraws an offer other than the one the page showed, and can also set the rider Offline (disabled while they hold a job); every unanswered offer row on the board has Withdraw, a stuck one is red and shows since when once older than a day; a rider's page lists their open offers; the setting `offerStuckMinutes` on the matching card. Tests by agy. Merged 12 December.

Scope row 240 (address lookup does not depend on the public map service; spec 0073) copied the backend's new code `ADDRESS_SEARCH_UNAVAILABLE` word for word (`5679c1f`), which the parity test checks. Merged 13 December.

Scope row 225 (the rider is told when a job is taken away; spec 0070) left the notification type `JOB_TAKEN_AWAY` out of this repo's copy of the backend's `NotificationEventType`, so the parity test failed against the backend default. It is now copied word for word, with its comment (13 December, run 9); nothing here sends or reads it.

Scope row 227 (the emergency contact is a callable number, from the test round) copied the backend's new code `EMERGENCY_PHONE_NOT_INTERNATIONAL` word for word (`02d5b1f`), which the parity test checks. Merged 13 December.

Scope row 256 (the deliveries list fits its pane and filters by what it shows, from the test round) was built on the branch `fix/deliveries-list-fits` and merged in on 13 December. The pager moved out of the table, whose width its footer cell had set, and is short: First, Previous, five numbers, Next, Last, with "Page X of Y" beside it. The key columns are Order, Status, Restaurant, Courier, a new Requested time and the buttons, with Size, Deliver to and Price behind More columns, so the table is the pane's width at 1280 and 820 px (it was 2299 px). The Restaurant column shows the account the filter picks, with the typed pickup name under it when it differs; an unnamed account reads "No name" and its short id (`c83da3b`, review fixes `7d675f6`; tests by agy `0102e22`).

Scope row 257 (a restaurant password change warns about its API key first, from the test round) was built on the branch `fix/password-change-warns-key` and merged in on 13 December. Set New Password's first step now says, in a note box, that the restaurant's API key is replaced too, when the restaurant has one; the restaurant is read afresh when the dialog opens, and the step after confirming is unchanged (`898f4f1`, review fixes `7e2b75b`; tests by agy `8b2d4c0`).

Scope row 264 (admin cosmetic fixes from the test round) was built on the branch `fix/admin-cosmetic` and merged in on 13 December. Needs attention rows keep their words readable and wrap the buttons below; each active SOS has its own banner, and two or more awaiting close fold into one line linking `/sos`; the country select lists Greece first with plain names in the reader's language; a restaurant phone is saved compact by the dispatch line rule and refused otherwise; a rider's Edit details checks phone and email as Add does, the emergency phone needs + and a country code, and only changed fields are checked and sent; the Deliveries and Riders status buttons fit one line at 820 px; product report rows read "Order #<code>". A new parity test compares both phone rules with the backend's files (`4218272`, review fixes `7a9a7bd`; tests by agy `f62cfff`). The complaint finding and the admin's display name went to rows 267 and 268.

Scope row 242 (the order page shows the right times, from the test round), adminweb half, was built on the branch `fix/order-times-right` and merged in on 13 December. The delivery page names each time for what it holds: "Ready time asked" or "Picked up", "Drop off time asked" or "Delivered", decided by the status and, for a cancelled or failed delivery, by its events (a reassign after pickup included), with neutral labels while those cannot decide; the estimate reads "ETA when ordered", since nothing moves it (`ae6251d`, rulings `b174818`; tests by agy `f02a38c`). The request-web half waits on a backend field that keeps the estimate current.

Scope row 258 (the offer reasons card avoids rating words, value 5) was built on the branch `fix/offer-reasons-neutral` and merged in on 13 December. The matcher's per offer cost reads "Matching cost" / «Κόστος αντιστοίχισης», not "Score" / «Βαθμολογία», on the card's line, the candidates caption and column, and the two fairness hints on Instance configuration; the order and the figures are unchanged. A test guards the card and its strings against rating words in both languages (`2c1fb39`, `b5d06c0`; tests by agy `3192a36`). Reviewed by Fable (approve with nits).

With rows 256, 257, 264, 242 and 258 the suite is at **4153 passing tests** (232 suites), checked against the merged backend default.

Scope row 326 (a withdrawn complaint no longer waits for a reply) was built on the branch `fix/withdrawn-complaint-reply` on 22 December. A complaint that was withdrawn or decided before the rider answered still said it was waiting for their reply. It now says "No reply." or «Χωρίς απάντηση.», which blames nobody, and an open one still says it waits (`98c657e`, `70feaf8`). Reviewed by Fable; tests written by agy (`2ac141e`); seen in a browser in both languages.

Scope row 291 (a rider never waits for a restaurant's own system, spec 0079, GA), adminweb half, was built on the branch `feat/webhooks-off-rider-path` on 17 December, after its backend half. A restaurant's page gains a card for messages to its own system: whether they are signed and since when, the last one its system received, how many wait, the ones given up in the last 7 days (newest 100) each with Send again, and New secret, whose value is shown once and then dropped from the page's memory. Saving an address in Edit details shows the secret it made, once, the same way. A delivery's page lists the order's messages with their status and tries. The hand edited SDK gains the restaurant's signing fields, the message model and the four routes; the six `WEBHOOK_` server codes are copied word for word in both languages, and the Privacy page names the new nightly step (`d44e524`, `174eff1`, `ee4625a`). Reviewed by Fable (blocked): Edit details reset itself when the page read the restaurant again after the save, so the new secret vanished before anyone saw it; it now resets only when it opens. The card refreshes every 30 seconds while the page is visible, Send again and New secret carry labels a screen reader can read, and the wording is plainer ("Received" / «Ελήφθη», "Waiting to send" / «Περιμένει αποστολή») (`37cb056`). Tests by fresh Claude agents, agy out of quota (`87a52ae`, `7169acc`). Checked live against the backend half: the secret shows after Edit details and is still there after a refresh. On 22 December the branch took in the main branch (rows 292 to 300), and agy's second review (GA) followed: the edit and create dialogs cannot be closed while they save, since the answer may carry a secret or password shown once; an erased restaurant has no New secret button and is not sent to Edit Details; Send again shows only while the restaurant has an address; "the previous secret still signs" shows only while messages are signed; and a secret that will not copy is called text, not a key (`36f00d4`). Tests by agy, with 15 bugs put back by hand; the edit dialog checked in Chrome in both languages against the real backend. 312 suites, 5722 tests pass.

Scope row 300 (a rider with no login shows no password or message button) was built on the branch `fix/rider-with-no-login` on 22 December. When a rider who left had their login erased at their request, their page no longer offers Change password, turns Message off and says why, and says that Reactivate asks for a new email, in Greek and English (`c90d154`). In the Reactivate window, an email another login has now marks the box. After an erase, an open rider's or restaurant's page asks the server again. From the review (`3e9400a`): the rider's account is asked for again every 30 seconds, so an erase by another admin reaches an open page, and a Change password window left open closes. Checked in headless Chrome in both languages, with the server's answers played in the browser. Reviewed by Fable (approve with nits); tests written by agy, with 23 bugs put back by hand. 307 suites, 5575 tests pass.

Scope row 301 (only Reactivate gives an erased rider a new email, spec 0078, AC-18, from row 300's review), adminweb half, was built on the branch `fix/new-email-only-on-reactivate` on 22 December, after its backend half. For a rider who left and had their login erased, Edit details has no email box; in its place it says the login was erased and that Reactivate asks for a new email, in Greek and English (`8f2780b`). It also holds when another admin erases the login while the window is open: what was typed in the box is not sent and doesn't lock Save. The note about signing the rider out shows only when the admin changed the box. Checked in headless Chrome in both languages. Reviewed by Fable (approve with nits, `6da4b16`); tests written by agy (`7a8020e`), with 6 bugs put back by hand. 313 suites, 5743 pass.

Scope row 299 (a job says "Reassigned" only when another rider took it, spec 0042, AC-8 and AC-15) was built on the branch `fix/reassigned-word` on 19 December. On a rider's page, the Time worked card says "Back to waiting" («Ξανά σε αναμονή») for an order that a dispatch stop or a long wait put back to waiting. It used to say "Reassigned", as if another rider had taken it. Checked in a browser in both languages. Reviewed on Fable; tests written by agy, with 6 bugs put back by hand.

Scope row 297 (someone who comes back after an erase gets a new login email, spec 0078, AC-18 and AC-19) was built on the branch `fix/login-email-on-return` on 19 December, with its backend half. Enabling a restaurant whose login was erased opens a window that asks for the new sign-in email, and then says to set a password. Reactivating a rider whose login was erased asks for it too: until now the server refused without one and this site had no box for it. The box also shows when the server asks for an email and the page did not know; a typed email that was not saved, because another admin was faster, is said (`918e8bb`, `2caedcc`). While nobody can sign in, the restaurant's page says so and offers no password, key or message. A restaurant whose name was erased offers nothing the server refuses. `RESTAURANT_NEEDS_EMAIL` is copied in English and Greek. Tests by a fresh Claude agent while agy was out of quota, put backs redone by hand. Reviewed by Fable (approve with nits). 306 suites, 5529 tests pass.

Scope row 296 (an erase holds its request, and a person who comes back is handled, spec 0078, AC-14, AC-19 and AC-20, GA) was built on the branch `fix/erase-holds-its-request` on 19 December, with its backend half. The page of a request about someone's data says when the name was erased for good, and then no longer says that the name stays; for someone who came back after their erase it says "They came back since, so this request erases nothing more." The refusal `RESTAURANT_ERASED` is copied in English and Greek, so enabling, editing or giving a key or password to an erased restaurant is refused in words. Enabling a restaurant or reactivating a rider loads the requests again, because it can close one (`ee1a45a`, `428840c`, `23469dd`). Tests by agy, put backs redone by hand. Reviewed by Fable (approve with nits). 302 suites, 5450 tests pass.

Scope row 292 (an order too old to open has a code of its own) was merged in on 19 December. The server's new sentence for a restaurant's own order past the history days, `ORDER_OLDER_THAN_HISTORY`, and its words for "day" and "days" are copied in English and Greek, so the test that compares the copies still passes. Admins never meet this refusal.

Scope row 46, slice 4 (the privacy notice editor, spec 0078, AC-21 to AC-23 and AC-26, GA) was built on the branch `feat/privacy-slice-4` and merged in on 18 December, after its backend half. The Privacy page starts with the three notices (riders, restaurants, customers): approved or not, when and by whom, whether changes wait for approval, and Edit. Edit opens `/privacy/notices/<audience>`: the Greek and English text side by side, a warning for a marker that does not exist or has no value yet, Save draft, Approve (with "Show this to everyone again" for riders and restaurants after the first approval), what readers will see with every marker filled, and every approved version. Approve stays off while there are unsaved changes. Instance configuration gains the co-op's four details, and the old Privacy policy entry is gone (`0daedf7`, `229d86f`). Reviewed by Fable (changes requested, all fixed): the editor waits for a fresh answer before it fills its boxes, a save names the approved version it started from, and a 409 on Save or Approve offers Load the latest, so no admin's text is replaced without a word (`2e64e1d`). Tests by fresh Claude agents, agy out of quota (`7d87fab`, `96118e7`); they found that Load the latest never appeared after a 409 and that the settings key copy lacked the four details (`a6836e3`). One test fails when code stores something in the browser that the notice does not list. 5388 tests pass.

Scope row 46, slice 3 (people's requests about their data, spec 0078, AC-13 to AC-20, GA) was built on the branch `feat/privacy-slice-3` and merged in on 17 December, after its backend half. A new **Data requests** item in the sidebar counts open requests due within 7 days, red with "!" when any is overdue and "?" when the count could not load or refresh. `/data-requests` lists open requests by due day and closed ones by outcome, and opens new ones (a customer's phone, a rider including those who left, or a restaurant; the day it arrived). A request's page shows who must be checked before anything else, what the co-op holds for a customer, the copy as a PDF or data file in Greek or English, erase behind a typed word ("erase" / «διαγραφή», any case or accents), close with an outcome, and the record of every act with its numbers. The backend's new sentences are copied word for word (`c3830bd`). Reviewed by Fable (changes requested): a rider asking only for a copy is never told to deactivate, and a member or enabled restaurant is said once, with "a copy and corrections are still possible"; the list, the badge, the downloads, the dialogs' focus and the Greek wording were put right (`97f52df`). Tests by a fresh Claude agent, agy out of quota (`bb16fe4`, `3b0d957`). Checked live against the merged backend. 296 suites, 5272 tests pass.

Scope row 46, slice 2 (what the admin site shows once more is erased, spec 0078, GA) was built on the branch `feat/privacy-slice-2` and merged in on 17 December, after its backend half. Where someone's words were erased (complaints, review requests, removal requests, rider and product reports, SOS, and the notes in a delivery's history) the page says "(text erased)", only where there surely were words; a complaint decided as no fault may never have had a note, so it gets no line. The Privacy page lists six more jobs in plain words. Time worked refuses days whose records are no longer kept, with the server's own sentence, and greys them out in the calendar; it reads the first kept day from the server (`keptFrom`) and never works it out itself. An offer whose list of compared riders is gone says so in place of the table. A rider whose personal data is erased is known by the server's `personalErasedAt` and has no Reactivate, Edit details, Change password, Message or Call. The Deactivate box and four help texts in Settings say what is now erased (`269dbb8`). Reviewed by Fable (approve with changes, all accepted): the erased rider is known by the server's date, not by the name «Πρώην διανομέας», which anyone could type; the first kept day comes from the server; a link to days too old shows the refusal (`283354b`, `fb9d0de`). Tests by a fresh Claude agent, agy out of quota (`b242e74`). Checked live on 17 December against the merged backend: the Privacy page lists all eleven jobs, the five nightly new ones waiting for their first run. Decisions 46.50 to 46.55. 291 suites, 5171 tests pass.

Scope row 285, adminweb half (a delivery's pages name the customer, found while building row 46) was built on the branch `fix/admin-customer-name` and merged in on 16 December. The delivery page and the status page read `customerName` and `customerPhoneNumber`, which the server declares and never fills, so the customer was always blank. Both now read the drop off's name. On the delivery page the Drop off card says Customer and Customer phone, and the Order card no longer repeats them; the two dead fields are gone from the hand edited SDK (`b16b9f5`). Reviewed by Fable (approve with nits). By its findings a name of only spaces shows the same dash as an empty one, on the lists and both pages (`8a61eb7`, `fcf06fb`), and the test fixtures no longer fill the dead fields. Tests by a fresh Claude agent, agy out of quota (`8998f48`). Checked in the browser on a held delivery; the dev database has no erased one, so that wording is covered by tests only. Decision 285.1. 283 suites, 5059 tests passed before the last fix, which adds 2; after it only the 813 deliveries tests ran again.

Scope row 46, slice 1 (old deliveries lose their customer, spec 0078, GA) was built on the branch `feat/privacy-slice-1` and merged in on 16 December, after its backend half. A Privacy page, under Settings in the sidebar, lists each job that erases personal data on its own: what it erases, when it last succeeded and how much it erased then. A job with no success for 48 hours is named in a yellow box and puts a `!` beside Privacy in the menu; a server that did not answer shows `?`, never silence. The page also says how many old deliveries still wait for a case to close. Settings gain a Privacy card with the six periods and their ranges, and Save stays off, with the server's own sentence, while a restaurant's order history would reach past the customer details period. An erased delivery says "Customer details erased" on the list, its page and its status page, and offers no action that needs the customer (`f686d71`). Reviewed by Fable (approve). By its findings the job list asks again when its answer is ten minutes old, on a page change and when the tab comes back, and always when the Privacy page opens: every page draws the menu anew, which had started the timer from zero each time (`7bb26c4`). Tests by a fresh Claude agent, agy out of quota (`864ab65`). Checked live in Greek and English against the new backend. Decisions 46.21 to 46.24. 283 suites, 5043 tests pass.

Scope row 282 (a pickup street saved with its number twice is pointed out, from row 250's review) was built on the branch `fix/pickup-number-twice-hint`, on top of row 281, and merged in on 15 December. The restaurant form, in Add and Edit Details, shows the full pickup address as it will be saved, made by the same function, and a hint when the street already ends in the house number ("Ermou 120" at 120). It is only a hint: nothing is removed and Save is never blocked, since "Parodos 3" at number 3 looks the same and is right (`f5425a4`). By review ruling the area that announces the hint to screen readers is always on the page (`911b70f`). Tests by a Claude agent while agy was out of quota (`a17489e`, `2657ef3`, 29 tests), put backs redone by hand. Reviewed by Sonnet (approve). 277 suites, 4922 tests pass.

Scope row 281 (a note that is too long is refused in words) was built on the branch `fix/note-length-in-words` and merged in on 15 December, with the backend half. The backend's two new sentences, `PICKUP_NOTE_LENGTH` and `DROPOFF_NOTE_LENGTH`, are copied in English and Greek (`2b450c2`).

Scope row 271 (map tiles come from a service the co-op chooses, spec 0077) was built on the branch `feat/coop-map-tiles` and merged in on 15 December. The dispatch map, the SOS trail, the restaurant's pickup pin and the service area map loaded their background from OpenStreetMap's public server, which told it where dispatch was looking. All four now draw the co-op's own map file of the Volos area from this app's own address (`/tiles/`, prepared by `./devup.sh tiles-data`), in Greek, through one component, `src/components/map/CoopTileLayer.tsx`, and protomaps-leaflet 5.1.0. No map asks any other host for anything; without the file a map keeps a plain background and says so. The service area map opens on Volos instead of upstream's Princeton, with a line on why it stops at the edge (`213fc33`, `b70985c`, `ec97034`; tests by a fresh Claude subagent, agy out of quota, `e4feec7`). By the review's rulings (Sonnet, changes requested) the dispatch, SOS and pickup maps are never limited by the area: an SOS trail of 25 km had the rider's newest point off screen, and a pickup pin in the wrong town could not be seen. The zoom limit of the service area map also comes back down when the window shrinks (`1371da2`; tests on the real Leaflet `9b9d670`, `2fc9bb2`).

Scope row 278 (the web apps install from scratch on Node 20, found in row 273) was built on the branch `fix/install-on-node-20` and merged in on 15 December. `@testing-library/jest-dom` 6.10.0 asks for Node 22 or newer, so `yarn install` refused on Node 20, the version this project uses. It is now `~6.9.1`, the last release that accepts Node 20 (`498545f`); it is used by tests only. The production build (`next build`) still fails on 34 older type errors in `src/ui-shared-utils/`, which row 275 removes.

Scope row 275 (delete the storefront leftovers and unused components, from the Fallow run) was built on the branch `chore/delete-storefront-leftovers` and merged in on 15 December. 41 files no page reached are gone, most of `src/ui-shared-utils/` among them, with the 12 packages only they used (`aa3b8c1`, `bf3d51e`, `de0863b`). Typecheck goes from 34 errors to **0** and lint from 2 errors to 0 (29 warnings stay), so `next build` passes for the first time. The script every page loads first drops from 508 kB to 376 kB. The import loop between `authApi.ts` and `utils/api.ts` is gone. With it the suite is at **4873 passing tests**.

Scope row 274 (remove the unused dependencies, from the Fallow run) was built on the branch `chore/remove-unused-packages` and merged in on 15 December. Storybook, its three orphan stories and the other unused packages are gone (`04829b7`, `3ee4f5e`): 1,960 installed versions, now 1,048, none of them changed. `eslint-config-prettier`, `@next/eslint-plugin-next` and `puppeteer-core` used to arrive only through them and are now declared. A `.fallowrc.json` names the two packages Fallow cannot see being used.

Scope row 280 (a full address never loses its house number, found in row 279) was built on the branch `fix/full-address-keeps-number` and merged in on 15 December. The restaurant's full pickup address left the number out when the street started with it, so "28ης Οκτωβρίου" at number 2 was saved as "28ης Οκτωβρίου". The street and number are now always joined as typed; a number may show twice, which the co-op prefers to a missing one (`cfb4adf`, tests `33381cf`).

Scope row 269 (an admin's edit of a rider's emergency phone is checked too, safety, from row 227's review) is tests only here, written on the branch `fix/admin-emergency-phone` and merged in on 13 December; the backend half, which refuses an admin's change of a rider's emergency phone to a number that is not international (`EMERGENCY_PHONE_NOT_INTERNATIONAL`, already copied here by row 227) and never refuses a phone sent back as stored, was merged the same day. The first tests (`89afe80`) were written before row 264 merged; since row 264 the Edit details dialog checks a changed emergency phone itself and sends only changed fields, so they were rewritten from the row's Done when (`4071f1a`, 12 tests): a changed phone that is not international is refused in the dialog in both languages and nothing is sent, a server refusal still shows the server's sentence in the admin's language, a name only edit never sends the stored phone (an old "123" included), and a changed phone is sent compacted. Tests by a Claude subagent while agy was out of quota, put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 268 (audit lines name the admin by name, from row 264) was built on the branch `fix/admin-display-name`, on top of row 255, and merged in on 13 December; the backend half (a display name on the admin's own account, refused over 60 characters with `ADMIN_DISPLAY_NAME_LENGTH`) was merged the same day. The sidebar footer shows the signed in admin's display name, or their login while none is set, and a click opens "Your name in records" to set or clear it; saving reads the account and the admin labels again, so the new name shows at once. Every line that names an acting admin reads "Name (login)", or the login alone when there is no name (`src/utils/adminLabel.ts`, the backend's shape), so a line stays tied to one account whatever the name becomes: report handled by, removal decided by, SOS closed by, restaurant availability, rider account changes, statement downloads, offline follow ups and product reports. `ADMIN_DISPLAY_NAME_LENGTH` and `ADMIN_DISPLAY_NAME_MISSING` are copied word for word (`ba028cf`, review rulings `9865cad`; tests by a Claude subagent while agy was out of quota `2434097`, put backs redone by hand). Reviewed by Fable (changes requested: a name alone is not unique and can copy a colleague's; ruled and fixed with the "Name (login)" shape).

Scope row 267 (a complaint can be decided as no fault, spec 0075, from row 264) was built on the branch `feat/complaint-finding` and merged in on 13 December; the backend half, which refuses a decision with no finding, was merged the same day. The Decide form asks for a finding (No fault, Upheld, Unclear; «Χωρίς υπαιτιότητα», «Βάσιμη», «Αδιευκρίνιστη»), with nothing chosen at first, and a note labelled Note / «Σημείωμα»; Record the decision stays unavailable, saying why, until a finding is chosen and, for Upheld, a note is written. An empty note is left out of the request. A decided complaint shows the finding word with the note under it, and an old decision shows its text alone. The list's status cell adds the finding ("Αποφασίστηκε · Βάσιμη"), and a finding filter holds the status at Decided; there is no filter by rider (value 5). The hand edited SDK gains `ComplaintFinding`, compared with the backend's list; the three server sentences are copied and `COMPLAINT_OUTCOME_LENGTH` is removed (`07ae671`, the filter built from the mirrored list `f8191bb`, review rulings `ac9013a`; tests by a Claude subagent while agy was out of quota `02fd8b3`, among them a value 5 check that no rider view names a finding or a count, put backs redone by hand). Reviewed by Fable (approve with nits). Verify is still owed.

Scope row 263 (a dispatch stop takes a written reason, and restart asks first, from the test round) was built on two branches, `fix/dispatch-restart-confirm` and `fix/dispatch-stop-reason` on top of it, and merged in on 13 December; the backend half (`DispatchStop.reasonText`) was merged the same day. Restart dispatch ran on one click, offering every waiting order to riders at once; it now opens "Restart dispatch?" with Keep it stopped and Restart now, in English and Greek. A failed restart shows its error inside the dialog, which stays open, and after a restart focus goes to Schedule, which is always on the page (`ff363d5`, review rulings `c1f70ae`; tests `15f2822`). The stop dialog (Stop now and Schedule) has an optional "In your words" box of up to 140 characters, sent trimmed as `reasonText`; riders and restaurants read it with the stop, and the panel's stop line, scheduled lines and history show it after the reason ("Other: road closed for the festival"). `DISPATCH_STOP_REASON_TEXT_LENGTH` is copied word for word (`0bdb80c`; tests `9e7df16`). Tests by a Claude subagent while agy was out of quota, put backs redone by hand. Reviewed by Fable, each branch (approve with nits).

Scope row 262 (after a hand back, the trail says when the order is offered again, from the test round) was built on the branch `fix/hand-back-skip-trail` and merged in on 13 December; the backend half was merged the same day. After a hand back the timeline said "no rider free" while the only free rider was just being skipped. While anyone is skipped for the order, the record now names who and until when: the backend's `NO_COURIER_AVAILABLE_SKIPPING` and its `SKIPPED_UNTIL` part are copied word for word into the event code lists and both languages' server texts, so the timeline no longer falls back to English (`ab430d8`; tests by a Claude subagent while agy was out of quota `337232e`, on Athens time in winter and summer, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 260 (chat lists and quick replies fit their audience, from the test round) was built on the branch `fix/chat-audience` and merged in on 13 December; the backend half, which offers the new list in a restaurant's thread and labels a thread by its latest subject, was merged the same day. Instance configuration gains "Dispatch quick replies to restaurants" (`chatQuickRepliesDispatchPartner`) beside the list now named "Dispatch quick replies to riders", with the same presets editor and limits; the setting is in the settings history labels, the save toast, the hand edited SDK and the `ConfigKey` copy (`c69dc3a`, four test strings following the renamed label `b3b1575`; tests by a Claude subagent while agy was out of quota `05c81ad`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 259 (surge pricing is marked or removed, spec 0074, GA, value 5) was built on the branch `fix/remove-surge` and merged in on 13 December; the backend half, which removes SURGE and replaces a stored one once at startup, on the record with its reason, was merged the same day. The enum copy, its labels in both languages and the three hand edited SDK models drop SURGE and hold only BY_DISTANCE and CUSTOM, so Instance configuration no longer offers dynamic pricing. The Change history answer gains an optional reason, and a row with no admin and a reason reads "The app: <reason>" in the Saved by column instead of "a removed admin" (`292f816`; tests by a Claude subagent while agy was out of quota `a91f56b`, among them a scan of every source file and both languages for surge or dynamic pricing, put backs redone by hand). Reviewed by Fable (approve with nits). agy's GA review of this half (FIX-NEEDED, ruled item by item in `docs/reviews/2026-12-13-opencourier-adminweb-fix-remove-surge-agy.md` in the workspace) led to one fix: the Saved by cell wraps like Before and After, since a reason can be 200 characters (`ba67101`); agy's tests pin it, an admin's login winning over a reason, the raw SURGE test now passing its key, and the value 5 scan catching planted words (`9055e1e`). Verify is still owed.

Scope row 255 (admin shows durations, names and words, not raw values, from the test round) was built on the branch `fix/admin-names-and-words` and merged in on 13 December; the backend half (`GET admin/v1/users/admin-labels`) was merged the same day. Waits read "45 min", "5 h 07 min" or "39 d 15 h" (`minutesText`), not "57117 λεπτά", on the dispatch cards, attention rows, the deliveries list and the offer card, and the offer card's times carry their date when not today. The door actions (MEET_AT_DOOR), the choices in the settings Change history (WHENEVER_FITS) and the built in pay policies ("Full compensation") read in words, policy names inside the pay policy menu's value too. Admins behind ids (dispatch stop history, shift slot history, a hand offer's reason, a split line) are named through `useAdminLabels`, and timeline lines name riders, the restaurant and admins instead of ids. The backend's reworded cancel sentences, which say who cancelled in words, are copied word for word (`0421f02`, test mocks `0b304c7`, review rulings `7e2ebc2`; tests by a Claude subagent while agy was out of quota `cbc9ad7`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 254 (the status menu offers only steps that can happen, from the test round) was built on the branch `fix/status-menu-possible-steps` and merged in on 13 December; the backend half, which refuses an admin's DISPATCHED or PICKED_UP while no rider holds the delivery with `ADMIN_STEP_NEEDS_RIDER`, was merged the same day. Before, such a step answered 200 and left a failed row on the trail. Both status menus now leave the two steps out while no rider holds the delivery (an open offer does not count), and the generic status page no longer offers Cancel in its menu: it shows the cancel dialog, which asks who asked for it. The new code is copied word for word (`a4b9a95`; tests by a Claude subagent while agy was out of quota `1a4a048`, put backs redone by hand). Reviewed by Fable (approve with nits).

Scope row 253 (an admin cancel keeps a reason, and its summary shows what moved, from the test round) was built on the branch `fix/admin-cancel-reason` and merged in on 13 December; the backend half was merged the same day. The cancel dialog has an optional reason box (up to 300 characters), sent only when it holds more than spaces; the backend keeps it on the cancel's record (`CANCELED_BY_ADMIN_WITH_NOTE`). The Cancellation card, which said "none" where a reassign award or a split leg charge was paid, lists every payment to a rider (who, amount, why; a payout counted inside the delivery's pay says so) and every charge to the restaurant, one line each; with an older backend it keeps its old two rows. `CANCELED_BY_ADMIN_WITH_NOTE` and `ADMIN_REASON_ONLY_ON_CANCEL` are copied word for word (`6423079`, review fix `a56f266`; tests by a Claude subagent while agy was out of quota `c795a9b`, through the real mutation, put backs redone by hand). Reviewed by Fable (blocked: the mutation never sent the reason; fixed).

Scope row 252 (setting limits are checked on the settings page, from the test round) was built on the branch `fix/setting-limits-checked` and merged in on 13 December; the backend half, which codes the settings save's other refusals, was merged the same day. Save stayed on above a range and only the backend refused. Now `settingLimits.ts`, a hand copy of the backend's `NUMERIC_SETTING_RULES` (43 settings), drives each number box's arrows, an error under the box and a blocker in the save bar that turns Save off, in the backend's order and the reader's language; why a setting refuses 0 and what 0 switches off are worded per setting in both languages, and the five boxes whose help gave no range now show one (`f85eb2e`). By review ruling the per km rate takes the fractions the backend accepts, and the three settings that refuse 0 with no lower limit have arrows that stop at 1 (`be6fc5b`); the per km rate's line shows a fractional rate in full, «0,875 €» rather than «0,88 €» (`bdfe0f2`). The backend's 15 new `SETTING_*` codes are copied word for word at the merge (`9aa976f`). Tests by a Claude subagent while agy was out of quota (`f18e6a1`, the limits table read against the backend's both ways), put backs redone by hand. Reviewed by Fable (approve with nits).

Scope row 245 (a new saved customer is not "used", from the test round) was built on the branch `fix/customer-never-used` and merged in on 13 December; the backend half, where a customer's last use stays empty until an order makes or uses it, was merged the same day. The hand edited SDK reads `lastUsedAt` as possibly null, and a restaurant's saved customers card (`PartnerCustomersCard`) says "not used yet" / «αχρησιμοποίητος» (request-web's words) where it would have formatted an empty date as 1970 (`f55f6f8`; tests by a Claude subagent while agy was out of quota `9e7ed1b`, through the real SDK, put backs redone by hand).

Scope row 242 (the order page shows the right times, from the test round), the second adminweb part, was built on the branch `fix/eta-label-current` and merged in on 13 December; the backend half, which keeps `dropoffEta` current (the ready time plus the route minutes at create and at each +5/+10/+15, the pickup moment plus them at pickup), was merged the same day. The estimate's label "ETA when ordered" became "Estimated delivery" / «Εκτιμώμενη ώρα παράδοσης», request-web's words (`dc0d8a9`), and by review ruling the estimate is hidden once a delivery is delivered, cancelled or failed, as on request-web's order page (`4d66fb1`); seven older assertions follow the new label (`c0a93c8`). Tests by a Claude subagent while agy was out of quota (`1d636ad`), put backs redone by hand. Reviewed by Fable (request changes, for the seven old assertions; ruled and fixed).

Scope row 236 (the drop off area names a neighbourhood, spec 0072), adminweb half (AC-6), was built on the branch `feat/town-name-setting` and merged in on 13 December; the backend half, which stores the drop off pin's neighbourhood and falls back to this setting, was merged the same day. Instance configuration gains a "Town name" / «Όνομα πόλης» box (`townName`) beside the dispatch phone, with a one line hint that riders see it when no neighbourhood is known; it is sent trimmed, refused past 60 characters counted as the backend counts them, and its placeholder reads as an example, «π.χ. Βόλος». `TOWN_NAME_TOO_LONG` and the `ConfigKey` are copied word for word (`2539534`, review nit `b7fa581`; tests by a Claude subagent while agy was out of quota `cb941fe`, put backs redone by hand). Reviewed by Fable (approve with nits). Verify still owes a load, change, save and reload in the browser, and the area checked in both languages in admin and the rider app.

Scope row 235 (the notes the rider sees are said once, from the test round) was built on the branch `fix/notes-said-once` and merged in on 13 December, with its request-web and courier app halves. The delivery page's detail lists keep the line breaks a note was written with (`whitespace-pre-line`), so a two line note reads as two lines (`f55e2b9`; tests by a Claude subagent while agy was out of quota `7d811ea`, put backs redone by hand). Reviewed by Fable (approve with nits).

Merging rows 235 to 269 together took two commits of their own. `9aa976f` makes the server texts the merged backend's word for word: rebasing row 255 onto row 253 had left a stray line and two `CANCELED_BY_ADMIN` entries in the English cancel templates, and row 252's 15 `SETTING_*` codes, row 249's four name length codes and row 246's two reworded Greek reset sentences were owed. `f51004d` copies row 246's reset mail sentence (`server.mail.resetBodyWebsite`) and moves four older tests to the merged rows (mechanical).

With rows 235 to 269 the suite is at **4777 passing tests** (268 suites, 20 skipped on purpose by row 252), checked against the merged backend default `6535f66`.

Scope row 218 (a dispatch stop pays the rider once, on the record; spec 0068) copied the three new pay event codes word for word with their timeline labels and the private enum copy (`e8d0c53`). The time worked card already sums the counted `amountCents`, so a settled payout counts 0 there with no change. Merged 12 December.

Scope row 251 (every server sentence a person reads has Greek words, from the test round) copied the backend's new codes word for word (`ddc91a6`): the quote refusals `QUOTE_*`, the settings refusals `SETTING_*` and the chat group's `REPORT_LINE`. The settings page's save toast already words a refusal by its code, so a refused value now reads in Greek with the setting and its limit filled in. Tests by agy (`1c7083c`); plainer Greek after review (`9986af8`). Merged 11 December.

Scope row 219 (Reassign offers only riders who can take the job, GA, from the test round), adminweb half, was built on the branch `fix/reassign-online-rider` and merged in on 11 December, with the backend half. The Reassign dialog and the hand offer picker show each rider's status, list riders who can take the job first (Online, then Last call, Offline last; `ridersForAssignment`), do not let an Offline rider be picked (`canBeGivenWork`), and read the rider list afresh each time they open (it was the page's cached copy, so a rider who came Online looked Offline), locked until it lands; the server's new `RIDER_OFFLINE` is copied word for word (`66fcd03`, review fixes after Fable's review; tests by agy `3cf0e8e`, `11169a8`, 3932 pass). Reviewed by Fable (changes requested, fixed).

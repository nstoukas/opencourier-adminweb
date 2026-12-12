import { shortId } from '@/utils/shortId'

// The deliveries list's restaurant names (row 256). The Restaurant filter picks a restaurant
// account (`partnerId`), so the Restaurant column shows that same account's name: before, the
// column showed the pickup name the restaurant typed on each request, which often is not the
// account's name, and the filter could not be matched to it.

// A restaurant the Restaurant select offers (spec 0017, AC-7): its id and the label shown.
export type RestaurantOption = { id: string; name: string }

// The same, plus the account's own name without any id after it (null when it has none). The
// column compares the pickup name with this, never with the label (row 256 review).
export type RestaurantAccount = RestaurantOption & { accountName: string | null }

// A restaurant account as the partners list gives it; the name may be missing.
type Account = { id: string; name?: string | null }

// One label per account, the same in the filter and in the column. Two accounts with the same
// name get the end of their id after it, so the filter never offers two identical lines. An
// account with no name shows `noName` (the reader's "No name") and the end of its id, short
// enough not to widen the column (row 256 review).
export function restaurantOptions(accounts: Account[], noName: string): RestaurantAccount[] {
  const named = accounts.map((account) => ({ id: account.id, accountName: account.name?.trim() || null }))
  // How many accounts carry each name.
  const uses = new Map<string, number>()
  for (const { accountName } of named) {
    if (accountName) uses.set(accountName, (uses.get(accountName) ?? 0) + 1)
  }
  return named
    .map(({ id, accountName }) => {
      if (!accountName) return { id, name: `${noName} · #${shortId(id)}`, accountName }
      const shared = (uses.get(accountName) ?? 0) > 1
      return { id, name: shared ? `${accountName} · ${shortId(id)}` : accountName, accountName }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

// What the Restaurant column shows for one delivery: the account's label, and the pickup name
// underneath only when it says something other than the account's name. Before the accounts
// load (or for an account the list does not have), the pickup name alone, so the cell is never
// empty for long.
export function restaurantCell(
  delivery: { partnerId?: string | null; pickupBusinessName?: string | null },
  accountById: Map<string, RestaurantAccount>,
): { account: string | null; pickup: string | null } {
  const pickup = delivery.pickupBusinessName?.trim() || null
  const found = delivery.partnerId ? accountById.get(delivery.partnerId) : undefined
  if (!found) return { account: null, pickup }
  const same =
    pickup !== null && found.accountName !== null && pickup.toLocaleLowerCase() === found.accountName.toLocaleLowerCase()
  return { account: found.name, pickup: same ? null : pickup }
}

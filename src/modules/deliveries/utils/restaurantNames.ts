import type { RestaurantOption } from '../components/DeliveriesListFilters'
import { shortId } from '@/utils/shortId'

// The deliveries list's restaurant names (row 256). The Restaurant filter picks a restaurant
// account (`partnerId`), so the Restaurant column shows that same account's name: before, the
// column showed the pickup name the restaurant typed on each request, which often is not the
// account's name, and the filter could not be matched to it.

// A restaurant account as the partners list gives it; the name may be missing.
type Account = { id: string; name?: string | null }

// One label per account, the same in the filter and in the column. Two accounts with the same
// name get the end of their id after it, so the filter never offers two identical lines.
export function restaurantOptions(accounts: Account[]): RestaurantOption[] {
  const named = accounts.map((account) => ({ id: account.id, name: account.name?.trim() || account.id }))
  // How many accounts carry each name.
  const uses = new Map<string, number>()
  for (const account of named) uses.set(account.name, (uses.get(account.name) ?? 0) + 1)
  return named
    .map((account) =>
      (uses.get(account.name) ?? 0) > 1 ? { id: account.id, name: `${account.name} · ${shortId(account.id)}` } : account,
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

// What the Restaurant column shows for one delivery: the account's label, and the pickup name
// underneath only when it says something else. Before the accounts load (or for an account the
// list does not have), the pickup name alone, so the cell is never empty for long.
export function restaurantCell(
  delivery: { partnerId?: string | null; pickupBusinessName?: string | null },
  labelById: Map<string, string>,
): { account: string | null; pickup: string | null } {
  const pickup = delivery.pickupBusinessName?.trim() || null
  const account = delivery.partnerId ? labelById.get(delivery.partnerId) ?? null : null
  if (!account) return { account: null, pickup }
  const same = pickup !== null && pickup.toLocaleLowerCase() === account.toLocaleLowerCase()
  return { account, pickup: same ? null : pickup }
}

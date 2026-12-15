import type { TFunction } from 'i18next'
import type { DeliveryAdminDto } from '@/backend-admin-sdk'

// Spec 0078 (AC-5): who a delivery is for, in one line: the customer's name, "Customer details erased" once the
// co-op's period has passed, or a dash when no name was ever sent. Every list and card names the customer through this.
// `Pick` takes only the two fields it reads, so any object that has them will do.
export function customerText(
  delivery: Pick<DeliveryAdminDto, 'dropoffName' | 'customerErasedAt'>,
  t: TFunction,
): string {
  if (delivery.customerErasedAt) return t('deliveries.customerErased')
  return delivery.dropoffName || t('common.dash')
}

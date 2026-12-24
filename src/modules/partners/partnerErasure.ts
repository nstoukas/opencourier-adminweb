import type { PartnerAdminDto } from '@/backend-admin-sdk'

// Whether the restaurant's name was erased for good (spec 0078, AC-19). Only the server's date says so, never the name
// «Πρώην κατάστημα» that replaces it: anyone could type that one, as for a rider (couriers/courierDisplay.ts).
export function isErasedRestaurant(partner: Pick<PartnerAdminDto, 'personalErasedAt'>): boolean {
  return !!partner.personalErasedAt
}

// Whether its login was erased at its request (row 297): it has a login, and no email in it. One with no login at all never
// had an email to lose.
// Spec 0108: a dispatcher's answer holds neither the login nor its email, so there the server says it itself.
export function isLoginErased(partner: Pick<PartnerAdminDto, 'userId' | 'email' | 'loginErased'>): boolean {
  return partner.loginErased ?? (!!partner.userId && !partner.email)
}

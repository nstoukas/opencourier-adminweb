import { useRouter } from 'next/router'

export enum EAdminRoutes {
  HOME = '/',
  INSTANCE_CONFIGURATION = '/instance-configuration',
  LOGIN = '/login',
  PARTNERS = '/partners',
  PRODUCT_REPORTS = '/product-reports',
  PARTNER_NEW = '/partners/new',
  PARTNER_DETAILS = '/partners/[partnerId]',
  DELIVERIES = '/deliveries',
  DELIVERY_DETAILS = '/deliveries/[deliveryId]',
  COURIERS = '/couriers',
  COURIER_NEW = '/couriers/new',
  COURIER_DETAILS = '/couriers/[courierId]',
  // Riders' SOS incidents (spec 0022).
  SOS = '/sos',
  // The co-op's weekly shift slots (spec 0026).
  SHIFT_SLOTS = '/shift-slots',
  SOS_DETAILS = '/sos/[sosId]',
  // Dispatch's chat inbox (spec 0034, chat).
  CHAT = '/chat',
  // One page file answers /chat and /chat/<id> (an optional catch all), so the inbox survives opening a thread.
  CHAT_THREAD = '/chat/[[...threadId]]',
  // What each restaurant owes, per month (spec 0036). `?month=YYYY-MM` picks the month.
  CHARGES = '/charges',
  // One restaurant's charges and bills for a month.
  CHARGES_PARTNER_MONTH = '/charges/[month]/[partnerId]',
  // A bill's printable statement, in Greek, without the sidebar.
  CHARGES_STATEMENT = '/charges/statement/[billId]',
  // Riders' review requests, answered by a person (spec 0038).
  REVIEWS = '/reviews',
  // Complaints both ways, decided by a person (spec 0052). No rider's count or list anywhere.
  COMPLAINTS = '/complaints',
  COMPLAINT_DETAILS = '/complaints/[complaintId]',
  // Riders' notes about places: flagged first, a search by street, delete and dismiss (spec 0053).
  ADDRESS_NOTES = '/address-notes',
  SPLIT_REQUESTS = '/split-requests',
  // The co-op's time worked totals (spec 0040).
  TIME_WORKED = '/time-worked',
  // What admins did on deliveries (spec 0107).
  HISTORY = '/history',
  // What is erased on its own and whether it runs (spec 0078).
  PRIVACY = '/privacy',
  // Spec 0078 (AC-13 to AC-20): people's requests about their data.
  DATA_REQUESTS = '/data-requests',
  DATA_REQUEST_DETAILS = '/data-requests/[requestId]',
  // Spec 0078 (AC-21 to AC-23): one privacy notice's editor; [audience] is riders, restaurants or customers.
  PRIVACY_NOTICE = '/privacy/notices/[audience]',
  // Who can sign in to this dashboard (spec 0108).
  LOGINS = '/logins',
  LOGIN_NEW = '/logins/new',
  LOGIN_DETAILS = '/logins/[loginId]',
}

export const Routes = Object.values(EAdminRoutes)

type NavigationArgs = {
  query?: Record<string, string>
  search?: string | null | undefined
}

/** Handle admins web apps navigation. */
export const useAdminPageNavigator = () => {
  const router = useRouter()
  return {
    goHome: (args?: NavigationArgs) => router.push({ pathname: EAdminRoutes.HOME, ...args }),
    goToLogin: (args?: NavigationArgs) => router.push({ pathname: EAdminRoutes.LOGIN, ...args }),
    goToPartners: (args?: NavigationArgs) => router.push({ pathname: EAdminRoutes.PARTNERS, ...args }),
    goToPartnerDetails: (partnerId: string, args?: NavigationArgs) => {
      const { query = {}, ...otherArgs } = args ?? {}
      return router.push({
        pathname: EAdminRoutes.PARTNER_DETAILS,
        query: { partnerId, ...query },
        ...otherArgs,
      })
    },
    goToCouriers: (args?: NavigationArgs) => router.push({ pathname: EAdminRoutes.COURIERS, ...args }),
    goToCourierDetails: (courierId: string, args?: NavigationArgs) => {
      const { query = {}, ...otherArgs } = args ?? {}
      return router.push({
        pathname: EAdminRoutes.COURIER_DETAILS,
        query: { courierId, ...query },
        ...otherArgs,
      })
    },
    goToDeliveries: (args?: NavigationArgs) => router.push({ pathname: EAdminRoutes.DELIVERIES, ...args }),
    goToDeliveryDetails: (deliveryId: string, args?: NavigationArgs) => {
      const { query = {}, ...otherArgs } = args ?? {}
      return router.push({
        pathname: EAdminRoutes.DELIVERY_DETAILS,
        query: { deliveryId, ...query },
        ...otherArgs,
      })
    },
  }
}

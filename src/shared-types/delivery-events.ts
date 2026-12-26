export enum EnumDeliveryEventType {
  CREATED = 'CREATED',
  CONFIRMED = 'CONFIRMED',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  DISPATCHED = 'DISPATCHED',
  CANCELED = 'CANCELED',
  FULFILLED = 'FULFILLED',
  ARRIVED_AT_DROPOFF_LOCATION = 'ARRIVED_AT_DROPOFF_LOCATION',
  DROPPED_OFF = 'DROPPED_OFF',
  ARRIVED_AT_PICKUP_LOCATION = 'ARRIVED_AT_PICKUP_LOCATION',
  PICKED_UP = 'PICKED_UP',
  ON_THE_WAY = 'ON_THE_WAY',
  FAILED = 'FAILED',
  // Offer expiry (spec 0002). The platform records these by itself; an admin never submits
  // them, so they are deliberately absent from STATE_MACHINE and the admin event menus.
  OFFERED = 'OFFERED',
  OFFER_EXPIRED = 'OFFER_EXPIRED',
  // Spec 0058: an admin withdrew an open offer. A platform event: never in STATE_MACHINE or ADMIN_PATH_EVENTS.
  OFFER_WITHDRAWN = 'OFFER_WITHDRAWN',
  NO_COURIER_AVAILABLE = 'NO_COURIER_AVAILABLE',
  // A delivery accepted but not picked up, sent back to waiting when dispatch stops (spec 0014). A platform
  // record, never in STATE_MACHINE or the admin menus.
  RETURNED_TO_WAITING = 'RETURNED_TO_WAITING',
  // A cancelled job (spec 0015): the rider's pay and the food outcome. Platform records too, never
  // in STATE_MACHINE or the admin menus.
  COURIER_PAID_FOR_CANCELLATION = 'COURIER_PAID_FOR_CANCELLATION',
  FOOD_RETURNED = 'FOOD_RETURNED',
  FOOD_NOT_RETURNED = 'FOOD_NOT_RETURNED',
  // A rider gave an order back inside the free window (spec 0020). The rider's own step, recorded
  // by the backend: never in STATE_MACHINE or the admin menus. The timeline reads "Handed back".
  HANDED_BACK = 'HANDED_BACK',
  // A rider moved the drop off pin to where they stood (spec 0016, row 99). The rider's own step,
  // recorded by the backend: never in STATE_MACHINE or the admin menus.
  DROPOFF_POINT_CORRECTED = 'DROPOFF_POINT_CORRECTED',
  // The restaurant moved its ready time, or marked the food ready (spec 0023). Its own step,
  // recorded by the backend: never in STATE_MACHINE or the admin menus.
  READY_DELAYED = 'READY_DELAYED',
  FOOD_READY = 'FOOD_READY',
  // A wrong or missing product, and its resolution (spec 0032). Never in STATE_MACHINE or the admin menus.
  PRODUCT_REPORTED = 'PRODUCT_REPORTED',
  PRODUCT_REPORT_RESOLVED = 'PRODUCT_REPORT_RESOLVED',
  // A rider left a late order, and the pay for a wait (spec 0033). Recorded by the backend: never in
  // STATE_MACHINE or the admin menus.
  WAIT_UNDISPATCHED = 'WAIT_UNDISPATCHED',
  COURIER_PAID_FOR_WAIT = 'COURIER_PAID_FOR_WAIT',
  // A rider's request to come off an order, its answer and its pay (spec 0035). Recorded by the
  // backend, never in STATE_MACHINE or the admin menus; the timeline reads each one in words.
  REMOVAL_REQUESTED = 'REMOVAL_REQUESTED',
  REMOVAL_WITHDRAWN = 'REMOVAL_WITHDRAWN',
  REMOVAL_DECLINED = 'REMOVAL_DECLINED',
  REMOVAL_APPROVED = 'REMOVAL_APPROVED',
  COURIER_PAID_FOR_REMOVAL = 'COURIER_PAID_FOR_REMOVAL',
  PARTNER_CHARGED_FOR_REMOVAL = 'PARTNER_CHARGED_FOR_REMOVAL',
  COURIER_PAID_FOR_RETURN_TRIP = 'COURIER_PAID_FOR_RETURN_TRIP',
  // Spec 0068: a payout for a job taken away (a dispatch stop's return, an admin's Reassign), and its settling when
  // the same rider later delivered the order. Recorded by the backend with no status change.
  COURIER_PAID_FOR_DISPATCH_STOP = 'COURIER_PAID_FOR_DISPATCH_STOP',
  COURIER_PAID_FOR_REASSIGNMENT = 'COURIER_PAID_FOR_REASSIGNMENT',
  COURIER_PAY_SETTLED = 'COURIER_PAY_SETTLED',
  // A rider's review request, its answer and a pay correction (spec 0038). Recorded by the backend
  // with no status, never in STATE_MACHINE or the admin menus.
  REVIEW_REQUESTED = 'REVIEW_REQUESTED',
  REVIEW_ANSWERED = 'REVIEW_ANSWERED',
  COURIER_PAID_FOR_REVIEW = 'COURIER_PAID_FOR_REVIEW',
  // Spec 0043: no box size sent (the default used), the restaurant changed it, and an admin confirmed
  // putting a rider past a full box. Recorded by the backend with no status change, never in
  // STATE_MACHINE or the admin menus.
  BOX_SIZE_ASSUMED = 'BOX_SIZE_ASSUMED',
  // Spec 0112: the order was priced while the harsh weather supplement was on. Recorded by the backend with no status change.
  WEATHER_SUPPLEMENT_ADDED = 'WEATHER_SUPPLEMENT_ADDED',
  BOX_SIZE_CHANGED = 'BOX_SIZE_CHANGED',
  // Spec 0057: the restaurant resent an assumed size, confirming it.
  BOX_SIZE_CONFIRMED = 'BOX_SIZE_CONFIRMED',
  BOX_OVER_CAPACITY_CONFIRMED = 'BOX_OVER_CAPACITY_CONFIRMED',
  // Split at pickup (spec 0047): the rider's request, the admin's answer, the close (left or void) and
  // the restaurant's charge per new leg. Recorded by the backend, never in STATE_MACHINE or the admin menus.
  SPLIT_REQUESTED = 'SPLIT_REQUESTED',
  SPLIT_CONFIRMED = 'SPLIT_CONFIRMED',
  SPLIT_REFUSED = 'SPLIT_REFUSED',
  SPLIT_CLOSED = 'SPLIT_CLOSED',
  PARTNER_CHARGED_FOR_SPLIT = 'PARTNER_CHARGED_FOR_SPLIT',
  PARTNER_SPLIT_CHARGE_VOIDED = 'PARTNER_SPLIT_CHARGE_VOIDED',
  // Row 146: an accepted add on joined its rider's job; on the job, naming the added delivery. Recorded by
  // the backend, never in STATE_MACHINE or the admin menus.
  ADD_ON_JOINED = 'ADD_ON_JOINED',
  // Row 149: that add on left the job before its drop off; on the job, naming the add on. Recorded by the
  // backend, never in STATE_MACHINE or the admin menus.
  ADD_ON_LEFT = 'ADD_ON_LEFT',
  // Row 160: a restaurant's edit changed the tip, with the old and new amounts. Recorded by the backend,
  // never in STATE_MACHINE or the admin menus.
  TIP_CHANGED = 'TIP_CHANGED',
  // Spec 0110: an admin corrected who cancelled, or waived a restaurant's charge, or put it back. Recorded by the backend
  // with no status, never in STATE_MACHINE or the admin menus.
  CANCELLATION_CORRECTED = 'CANCELLATION_CORRECTED',
  PARTNER_CHARGE_WAIVED = 'PARTNER_CHARGE_WAIVED',
  PARTNER_CHARGE_PUT_BACK = 'PARTNER_CHARGE_PUT_BACK'
}

export enum EnumEventActor {
  COURIER = 'COURIER',
  ADMIN = 'ADMIN',
  PARTNER = 'PARTNER',
  // Events the platform raises on its own: automatic offers, expiries, "no rider free".
  SYSTEM = 'SYSTEM'
}

export enum EnumDeliveryEventSource {
  OPENCOURIER = 'OPENCOURIER',
  PARTNER_APP = 'PARTNER_APP'
}

// The words the event timeline shows for who caused an event and where it came from, so the
// page never prints the raw enum ("SYSTEM · OPENCOURIER").
export const EVENT_ACTOR_TO_HUMAN: Record<EnumEventActor, string> = {
  COURIER: 'Courier',
  ADMIN: 'Admin',
  PARTNER: 'Partner',
  SYSTEM: 'System',
}

export const EVENT_SOURCE_TO_HUMAN: Record<EnumDeliveryEventSource, string> = {
  OPENCOURIER: 'OpenCourier',
  PARTNER_APP: 'Partner app',
}

export enum EnumDeliveryStatus {
  CREATED = 'CREATED',
  ASSIGNING_COURIER = 'ASSIGNING_COURIER',
  ACCEPTED = 'ACCEPTED',
  DISPATCHED = 'DISPATCHED',
  COURIER_ARRIVED_AT_PICKUP_LOCATION = 'COURIER_ARRIVED_AT_PICKUP_LOCATION',
  PICKED_UP = 'PICKED_UP',
  ON_THE_WAY = 'ON_THE_WAY',
  COURIER_ARRIVED_AT_DROPOFF_LOCATION = 'COURIER_ARRIVED_AT_DROPOFF_LOCATION',
  DROPPED_OFF = 'DROPPED_OFF',
  CANCELED = 'CANCELED',
  FAILED = 'FAILED'
}

export interface BaseDeliveryEvent {
  deliveryId: string
  type: EnumDeliveryEventType
  actor: EnumEventActor
  source: EnumDeliveryEventSource
  courierId?: string | null
  message?: string
}

export interface DeliveryCreatedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.CREATED
}
export interface DeliveryConfirmedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.CONFIRMED
}
export interface DeliveryAcceptedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.ACCEPTED
}
export interface DeliveryRejectedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.REJECTED
}
export interface DeliveryCanceledEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.CANCELED
}
export interface DeliveryFailedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.FAILED
}

export interface DeliveryFulfilledEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.FULFILLED
}

export interface DeliveryDispatchedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.DISPATCHED
}

export interface DeliveryCourierArrivedAtPickUpLocationEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.ARRIVED_AT_PICKUP_LOCATION
}

export interface DeliveryPickedUpEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.PICKED_UP
}

export interface DeliveryCourierArrivedAtDropOffLocationEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.ARRIVED_AT_DROPOFF_LOCATION
}
export interface DeliveryOnTheWayEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.ON_THE_WAY
}

export interface DeliveryOfferedEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.OFFERED
}
export interface DeliveryOfferExpiredEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.OFFER_EXPIRED
}
export interface DeliveryOfferWithdrawnEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.OFFER_WITHDRAWN
}
export interface DeliveryNoCourierAvailableEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.NO_COURIER_AVAILABLE
}

export interface DeliveryDroppedOffEvent extends BaseDeliveryEvent {
  type: typeof EnumDeliveryEventType.DROPPED_OFF
  deliveredData: {
    imageData?: Buffer
    imageName?: string
    imageType?: string
  }
}

export type DeliveryEvent =
  | DeliveryCreatedEvent
  | DeliveryAcceptedEvent
  | DeliveryDispatchedEvent
  | DeliveryRejectedEvent
  | DeliveryConfirmedEvent
  | DeliveryFulfilledEvent
  | DeliveryCourierArrivedAtPickUpLocationEvent
  | DeliveryPickedUpEvent
  | DeliveryOnTheWayEvent
  | DeliveryCourierArrivedAtDropOffLocationEvent
  | DeliveryDroppedOffEvent
  | DeliveryCanceledEvent
  | DeliveryFailedEvent
  | DeliveryOfferedEvent
  | DeliveryOfferExpiredEvent
  | DeliveryOfferWithdrawnEvent
  | DeliveryNoCourierAvailableEvent

export interface ResolvedPendingKeyRotation {
  accountKeys: []
}

export interface DeliveryStatusUpdateEvent {
  deliveryId: string
  oldStatus: EnumDeliveryStatus
  status: EnumDeliveryStatus
  event: DeliveryEvent
  courierId?: string
}

export const ACTIVE_STATUSES: EnumDeliveryStatus[] = [
  EnumDeliveryStatus.CREATED,
  EnumDeliveryStatus.DISPATCHED,
  EnumDeliveryStatus.PICKED_UP,
  EnumDeliveryStatus.ON_THE_WAY,
  EnumDeliveryStatus.DROPPED_OFF,
  EnumDeliveryStatus.CANCELED,
]
export const NOT_ACTIVE_STATUSES: EnumDeliveryStatus[] = [EnumDeliveryStatus.CANCELED, EnumDeliveryStatus.DROPPED_OFF]

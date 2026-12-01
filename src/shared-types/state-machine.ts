import { EnumDeliveryEventType, EnumDeliveryStatus } from "./delivery-events";

// The one list of the words a person reads for each delivery status. StatusBadge, the event
// timeline and the admin status page all read it, so a status has one name everywhere. The
// words are the design system's (opencourier-design-system, components/StatusBadge).
export const STATUS_TO_HUMAN: Record<EnumDeliveryStatus, string> = {
	CREATED: 'Created',
	ASSIGNING_COURIER: 'Assigning Courier',
	ACCEPTED: 'Accepted',
	DISPATCHED: 'Dispatched',
	COURIER_ARRIVED_AT_PICKUP_LOCATION: 'Courier at Pickup',
	PICKED_UP: 'Picked Up',
	ON_THE_WAY: 'On the Way',
	COURIER_ARRIVED_AT_DROPOFF_LOCATION: 'Courier at Dropoff',
	DROPPED_OFF: 'Dropped Off',
	CANCELED: 'Canceled',
	FAILED: 'Failed',
}

export type DeliveryStateTransitions = Partial<
	Record<EnumDeliveryEventType, EnumDeliveryStatus>
>

export type DeliveryStateNode = {
	on: DeliveryStateTransitions
}

/**
 * Admin `submit-event` / processDeliveryEvent (opencourier-backend) alignment:
 *
 * - CONFIRMED — not a status-changing admin event; omitted from STATE_MACHINE.
 * - ACCEPTED — offerDeliveryToCourierAsAdmin when CREATED / ASSIGNING_COURIER with no courier yet → ASSIGNING_COURIER;
 *   courier acceptance from ASSIGNING_COURIER → ACCEPTED. (Manual assign with courierId uses assignDeliveryToCourier.)
 * - DISPATCHED — ASSIGNING_COURIER → DISPATCHED, ACCEPTED → DISPATCHED.
 * - REJECTED — ASSIGNING_COURIER → ASSIGNING_COURIER for a rider's decline only; the admin route refuses it (spec 0056,
 *   400 ADMIN_REJECTED_REFUSED), so it is not in ADMIN_PATH_EVENTS.
 * - PICKED_UP — ACCEPTED | DISPATCHED | COURIER_ARRIVED_AT_PICKUP_LOCATION → PICKED_UP.
 * - CANCELED — non-terminal pre-dropoff states.
 * - DROPPED_OFF — PICKED_UP (spec 0055) | ON_THE_WAY | COURIER_ARRIVED_AT_DROPOFF_LOCATION → DROPPED_OFF. The admin route
 *   refuses it since spec 0055: an admin finishes a delivery with Mark delivered for the rider, so it is not in ADMIN_PATH_EVENTS. (Row 176: FULFILLED removed, as the
 *   backend's table never had it.)
 * - FAILED — per transitions below; also CANCELED → FAILED.
 * - OFFERED, OFFER_EXPIRED, NO_COURIER_AVAILABLE (spec 0002) — the backend keeps the delivery in
 *   ASSIGNING_COURIER for all three, but only the platform records them, so they are left out here
 *   on purpose: an admin must not submit them. The admin menus offer this table's events filtered by
 *   ADMIN_PATH_EVENTS (row 176, src/modules/deliveries/utils/adminEvents.ts).
 */
export const STATE_MACHINE: Record<EnumDeliveryStatus, DeliveryStateNode> = {
	[EnumDeliveryStatus.CREATED]: {
		on: {
			[EnumDeliveryEventType.ACCEPTED]: EnumDeliveryStatus.ASSIGNING_COURIER,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.ASSIGNING_COURIER]: {
		on: {
			[EnumDeliveryEventType.DISPATCHED]: EnumDeliveryStatus.DISPATCHED,
			[EnumDeliveryEventType.ACCEPTED]: EnumDeliveryStatus.ACCEPTED,
			[EnumDeliveryEventType.REJECTED]: EnumDeliveryStatus.ASSIGNING_COURIER,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.ACCEPTED]: {
		on: {
			[EnumDeliveryEventType.DISPATCHED]: EnumDeliveryStatus.DISPATCHED,
			[EnumDeliveryEventType.PICKED_UP]: EnumDeliveryStatus.PICKED_UP,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.DISPATCHED]: {
		on: {
			[EnumDeliveryEventType.ARRIVED_AT_PICKUP_LOCATION]: EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION,
			[EnumDeliveryEventType.PICKED_UP]: EnumDeliveryStatus.PICKED_UP,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.COURIER_ARRIVED_AT_PICKUP_LOCATION]: {
		on: {
			[EnumDeliveryEventType.PICKED_UP]: EnumDeliveryStatus.PICKED_UP,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.PICKED_UP]: {
		on: {
			[EnumDeliveryEventType.ON_THE_WAY]: EnumDeliveryStatus.ON_THE_WAY,
			// Spec 0055: an admin's finish for the rider (its own route and dialog; not offered by the event menus).
			[EnumDeliveryEventType.DROPPED_OFF]: EnumDeliveryStatus.DROPPED_OFF,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.ON_THE_WAY]: {
		on: {
			[EnumDeliveryEventType.ARRIVED_AT_DROPOFF_LOCATION]: EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION,
			[EnumDeliveryEventType.DROPPED_OFF]: EnumDeliveryStatus.DROPPED_OFF,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.COURIER_ARRIVED_AT_DROPOFF_LOCATION]: {
		on: {
			[EnumDeliveryEventType.DROPPED_OFF]: EnumDeliveryStatus.DROPPED_OFF,
			[EnumDeliveryEventType.CANCELED]: EnumDeliveryStatus.CANCELED,
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.DROPPED_OFF]: { on: {} },
	[EnumDeliveryStatus.CANCELED]: {
		on: {
			[EnumDeliveryEventType.FAILED]: EnumDeliveryStatus.FAILED,
		},
	},
	[EnumDeliveryStatus.FAILED]: { on: {} },
}

/**
 * The transitions this build knows for a Delivery's current status.
 *
 * STATE_MACHINE is typed `Record<EnumDeliveryStatus, …>`, which tells TypeScript every
 * lookup succeeds — but `status` arrives as a string the *backend* chose, and this file is a
 * hand-mirrored copy of the backend's machine. A status added there is an unknown key here
 * and reads back as `undefined`. Casting through a string index is what admits that, so the
 * callers get an empty transition list instead of a crash on `.on` of undefined.
 */
export function transitionsForStatus(status: string): DeliveryStateTransitions {
	const node = (STATE_MACHINE as Partial<Record<string, DeliveryStateNode>>)[status]
	return node?.on ?? {}
}

/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0034): the Dispatch board. GET /api/admin/v1/dispatch/board, asked every 10 s.
 * Times arrive as ISO strings (UTC).
 */

import * as runtime from '../runtime';
import type { DeliveryAdminDtoStatusEnum } from '../models/DeliveryAdminDto';

export interface DispatchBoardCardsDto {
    active: { total: number; toPickup: number; toDropoff: number };
    waiting: { total: number; oldestWaitingMinutes: number | null };
    // Row 221: `free` counts only riders matching can reach; `noPosition` the free ones it cannot (an older backend omits it).
    couriers: { total: number; busy: number; free: number; lastCall: number; noPosition?: number };
    deliveredToday: { total: number; medianMinutes: number | null };
}

export interface DispatchAttentionRowDto {
    id: string;
    // Plain string: rows 24 and 111 add kinds, and an older tab draws them as a plain row.
    kind: string;
    // Null: show no minutes (an offer with its deadline running, spec 0034 AC-5).
    since: string | null;
    deliveryId: string | null;
    sosId: string | null;
    issueId: string | null;
    threadId: string | null;
    status: DeliveryAdminDtoStatusEnum | null;
    courierId: string | null;
    orderReference: string | null;
    restaurantName: string | null;
    riderName: string | null;
    customerLabel: string | null;
    // The sentence the row reads. A report's note follows on a second line.
    detail: string;
    // Spec 0054 (AC-2): `detail` by code (a key of `server.board`) with its values, so the page says it in
    // the reader's language. Optional and nullable: an older backend sends none, a chat or SOS row null.
    detailCode?: string | null;
    detailParams?: Record<string, string | number | null> | null;
    held: boolean;
    // Spec 0035, only on a REMOVAL_REQUEST row. The approve sends `pickedUp` back as read here.
    removalRequestId?: string;
    pickedUp?: boolean;
    // Spec 0048 (AC-12), only on an OFFER_UNANSWERED row of a stack: the other order offered with it.
    // Optional and nullable: an older backend sends none, a single offer sends null.
    pairedDeliveryId?: string | null;
    pairedOrderReference?: string | null;
    // Row 81 (AC-12): true on the row of an add on, one more order offered to a rider on a job; the paired
    // fields then name that job. Optional: an older backend sends none.
    addOn?: boolean;
    // Spec 0069, only on an OFFER_UNANSWERED row: the rider it is offered to (courierId stays the holder), whether that
    // rider holds a job, and whether the offer is stuck. Optional: an older backend sends none.
    offeredCourierId?: string;
    offeredRiderHasJob?: boolean;
    stuck?: boolean;
}

export interface DispatchMapCourierDto {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    state: 'FREE' | 'BUSY';
    // `paired` (spec 0048): one of two orders offered or carried together; absent otherwise.
    carrying: { deliveryId: string; orderReference: string | null; offered: boolean; paired?: boolean }[];
}

export interface DispatchMapWaitingDeliveryDto {
    deliveryId: string;
    orderReference: string | null;
    latitude: number;
    longitude: number;
}

export interface DispatchMapDto {
    couriers: DispatchMapCourierDto[];
    waitingDeliveries: DispatchMapWaitingDeliveryDto[];
}

export interface DispatchBoardDto {
    generatedAt: string;
    cards: DispatchBoardCardsDto;
    attention: DispatchAttentionRowDto[];
    attentionMore: number;
    map: DispatchMapDto;
    dispatchStop: { active: boolean; until: string | null };
}

export class DispatchBoardApi extends runtime.BaseAPI {
    async getBoard(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DispatchBoardDto> {
        const headers: runtime.HTTPHeaders = {};
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        const response = await this.request({ path: '/api/admin/v1/dispatch/board', method: 'GET', headers, query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<DispatchBoardDto>(response).value();
    }
}

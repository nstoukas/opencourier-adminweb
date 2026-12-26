/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0036, row 109): what each restaurant owes, and bills admins make by hand.
 * GET /api/admin/v1/partner-charges/months/{month} (?partnerId=), GET .../months/{month}/partners/{partnerId},
 * POST /api/admin/v1/partner-bills, POST /partner-bills/{id}/undo, GET /partner-bills/{id}/statement.
 * Spec 0110: GET and POST /deliveries/{id}/cancellation-correction, POST /partner-charges/{id}/waive and /put-back.
 * Amounts are integer cents. A month is YYYY-MM, the Athens calendar month a charge was written in.
 */

import * as runtime from '../runtime';

// SPLIT_LEG (spec 0047): a box the rider could not take, charged as the extra rider's full pay.
export type PartnerChargeReason = 'CANCELLATION' | 'WAITING' | 'REMOVAL' | 'SPLIT_LEG';

// Spec 0110: an admin waived the charge itself, or correcting who cancelled took it back.
// LEG_ENDED (row 420): the app took it back, because a split leg ended with no rider to pay. No admin, no reason.
export type ChargeWaivedCause = 'ADMIN' | 'CORRECTION' | 'LEG_ENDED';

// One charge as the statement shows it. Nothing about the customer.
export interface PartnerChargeLineDto {
    id: string;
    // When the charge was written: decides its month.
    createdAt: string;
    // When the cancellation, the wait or the removal happened: shown on the line.
    happenedAt: string;
    reason: PartnerChargeReason;
    waitMinutes: number | null;
    removalLabel: string | null;
    // Row 388: the reason in Greek. Optional: a server from before that row does not send it.
    removalLabelEl?: string | null;
    // Spec 0047 (cross check 3): a WAITING line for the wait while dispatch split the order.
    // Optional: a server from before row 11 does not send it.
    splitWait?: boolean;
    amount: number;
    currencyCode: string;
    deliveryId: string;
    orderReference: string | null;
}

// A line on the admin pages also names the open bill that covers it, if any.
export interface PartnerChargeBilledLineDto extends PartnerChargeLineDto {
    billId: string | null;
    bill: { id: string; reference: string | null; createdAt: string } | null;
    // Spec 0110: set when the co-op took the charge back; it then counts in no total. The four are null while it counts.
    // Optional: a server from before row 414 does not send them.
    waivedAt?: string | null;
    waivedCause?: ChargeWaivedCause | null;
    waivedByLabel?: string | null;
    // Null on a waived charge: the text was erased, or the app waived it (LEG_ENDED).
    waiveReason?: string | null;
    // Null when a put back would be accepted now, else the code it would answer.
    putBackRefusal?: string | null;
}

export interface PartnerChargeOverviewLineDto extends PartnerChargeBilledLineDto {
    partnerId: string;
    partnerName: string;
}

// One per currency: amounts in different currencies are never added together.
export interface PartnerChargeTotalsDto {
    currencyCode: string;
    charged: number;
    billed: number;
    unbilled: number;
    // Spec 0110: charges taken back, in none of the three above.
    waived?: number;
}

export interface AmountTotalDto {
    currencyCode: string;
    amount: number;
}

export interface PartnerBillDto {
    id: string;
    month: string;
    reference: string | null;
    createdAt: string;
    billedByLabel: string;
    lineCount: number;
    totals: AmountTotalDto[];
    undoneAt: string | null;
    undoneByLabel: string | null;
    undoReason: string | null;
    chargeIds: string[];
}

export interface PartnerChargeMonthDto {
    month: string;
    restaurants: { partnerId: string; partnerName: string; count: number; waivedCount?: number; totals: PartnerChargeTotalsDto[] }[];
    charges: PartnerChargeOverviewLineDto[];
    // Earlier months that still hold unbilled charges, oldest first.
    earlierUnbilled: { month: string; count: number }[];
}

export interface PartnerChargePartnerMonthDto {
    partner: { id: string; name: string };
    month: string;
    charges: PartnerChargeBilledLineDto[];
    // Newest first, undone ones included.
    bills: PartnerBillDto[];
    totals: PartnerChargeTotalsDto[];
}

export interface PartnerBillStatementDto {
    partner: { name: string; pickupAddress: string | null };
    month: string;
    bill: PartnerBillDto;
    lines: PartnerChargeLineDto[];
    totals: AmountTotalDto[];
}

export interface PartnerBillCreateInput {
    partnerId: string;
    month: string;
    chargeIds: string[];
    reference?: string;
}

// Spec 0110: who cancelled an order, and what correcting it does to the restaurant's cancellation charge.
export type CancelledByWho = 'RESTAURANT' | 'CUSTOMER' | 'COOP';
export type ChargeEffect = 'NONE' | 'ADDED' | 'WAIVED' | 'PUT_BACK';

export interface CancellationCorrectionChoiceDto {
    cancelledBy: CancelledByWho;
    chargeEffect: ChargeEffect;
    // Both null when the effect is NONE.
    amount: number | null;
    currencyCode: string | null;
    // Why this choice is refused now (a code), beside the effect it would have had.
    refusal: string | null;
}

export interface CancellationCorrectionDto {
    // Null: an old order that never recorded who cancelled.
    cancelledBy: CancelledByWho | null;
    // Why nothing about this cancel can be corrected (a code); `choices` is then empty.
    blocked: string | null;
    choices: CancellationCorrectionChoiceDto[];
    // The open bill the cancellation charge is on, if any.
    bill: { id: string; reference: string | null; createdAt: string; month: string; partnerId: string } | null;
}

export interface CancellationCorrectionInput {
    // Who cancelled and what happens to the charge, as the page showed them.
    from: CancelledByWho | null;
    to: CancelledByWho;
    chargeEffect: ChargeEffect;
    reason: string;
}

export class PartnerChargeApi extends runtime.BaseAPI {
    private async authHeaders(json = false): Promise<runtime.HTTPHeaders> {
        const headers: runtime.HTTPHeaders = {};
        if (json) headers['Content-Type'] = 'application/json';
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        return headers;
    }

    async month(month: string, partnerId?: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerChargeMonthDto> {
        const query: runtime.HTTPQuery = partnerId ? { partnerId } : {};
        const response = await this.request({ path: `/api/admin/v1/partner-charges/months/${encodeURIComponent(month)}`, method: 'GET', headers: await this.authHeaders(), query }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerChargeMonthDto>(response).value();
    }

    async partnerMonth(month: string, partnerId: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerChargePartnerMonthDto> {
        const response = await this.request({ path: `/api/admin/v1/partner-charges/months/${encodeURIComponent(month)}/partners/${encodeURIComponent(partnerId)}`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerChargePartnerMonthDto>(response).value();
    }

    async createBill(input: PartnerBillCreateInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerBillDto> {
        const response = await this.request({ path: '/api/admin/v1/partner-bills', method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerBillDto>(response).value();
    }

    async undoBill(id: string, reason: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerBillDto> {
        const response = await this.request({ path: `/api/admin/v1/partner-bills/${encodeURIComponent(id)}/undo`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { reason } }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerBillDto>(response).value();
    }

    async statement(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerBillStatementDto> {
        const response = await this.request({ path: `/api/admin/v1/partner-bills/${encodeURIComponent(id)}/statement`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerBillStatementDto>(response).value();
    }

    async cancellationCorrection(deliveryId: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<CancellationCorrectionDto> {
        const response = await this.request({ path: `/api/admin/v1/deliveries/${encodeURIComponent(deliveryId)}/cancellation-correction`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<CancellationCorrectionDto>(response).value();
    }

    async correctCancellation(deliveryId: string, input: CancellationCorrectionInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<{ cancelledBy: CancelledByWho; chargeEffect: ChargeEffect }> {
        const response = await this.request({ path: `/api/admin/v1/deliveries/${encodeURIComponent(deliveryId)}/cancellation-correction`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<{ cancelledBy: CancelledByWho; chargeEffect: ChargeEffect }>(response).value();
    }

    async waive(chargeId: string, reason: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerChargeBilledLineDto> {
        const response = await this.request({ path: `/api/admin/v1/partner-charges/${encodeURIComponent(chargeId)}/waive`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { reason } }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerChargeBilledLineDto>(response).value();
    }

    async putBack(chargeId: string, reason: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PartnerChargeBilledLineDto> {
        const response = await this.request({ path: `/api/admin/v1/partner-charges/${encodeURIComponent(chargeId)}/put-back`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { reason } }, initOverrides);
        return await new runtime.JSONApiResponse<PartnerChargeBilledLineDto>(response).value();
    }
}

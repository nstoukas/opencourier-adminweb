/* tslint:disable */
/* eslint-disable */

import * as runtime from '../runtime';

// Spec 0052 (row 83): complaints both ways, with no ratings. Hand written, like the rest of this SDK.
// The list's only filters are status, about, (spec 0075) finding and (row 413) one order: the backend takes no rider id, so
// nothing here can list, count or sort a rider's complaints (cross check 13, binding value 5).

export type ComplaintStatus = 'OPEN' | 'AWAITING_REPLY' | 'DECIDED' | 'WITHDRAWN';
export type ComplaintAbout = 'RESTAURANT' | 'CUSTOMER' | 'RIDER';
export type ComplaintFiledBy = 'RIDER' | 'RESTAURANT' | 'ADMIN';
// Spec 0075 (row 267): a decision's coded finding, worded here from translation keys. Never counted or
// grouped per rider (value 5).
export type ComplaintFinding = 'NO_FAULT' | 'UPHELD' | 'UNCLEAR';
export type ComplaintCategory =
    | 'LONG_WAIT'
    | 'FOOD_NOT_READY'
    | 'UNSAFE_PACKAGING'
    | 'RUDE_STAFF'
    | 'ABUSE_OR_THREAT'
    | 'UNSAFE_ADDRESS'
    | 'NOT_ANSWERING'
    | 'LATE'
    | 'RUDE'
    | 'FOOD_DAMAGED'
    | 'OTHER';

// The job a complaint is on: enough to recognise it, nothing about the customer.
export interface ComplaintDeliverySummaryDto {
    id: string;
    // The restaurant's name.
    pickupName: string;
    createdAt: string;
}

// Admins see everything, with every name (AC-6).
export interface ComplaintAdminDto {
    id: string;
    delivery: ComplaintDeliverySummaryDto;
    filedBy: ComplaintFiledBy;
    // The rider, restaurant or admin who filed it (null if that admin user was deleted).
    filerName: string | null;
    filerCourierId: string | null;
    filerPartnerId: string | null;
    about: ComplaintAbout;
    aboutCourierId: string | null;
    aboutCourierName: string | null;
    // Only then may an admin enter the rider's reply for them (cross check 2).
    aboutCourierDeactivated: boolean;
    category: ComplaintCategory;
    text: string;
    // Slice 2: a rider's filing carries a photo; read it with photo(id). Never a key or a storage URL.
    hasPhoto: boolean;
    status: ComplaintStatus;
    createdAt: string;
    riderReply: string | null;
    repliedAt: string | null;
    // The admin who typed a deactivated rider's reply. Null when the rider replied in the app, and also
    // when that admin's account was deleted: read replyEnteredForRider to tell the two apart (row 126).
    replyEnteredBy: string | null;
    // True when an admin entered the reply for the rider, even if that admin's account is gone since.
    replyEnteredForRider: boolean;
    // Spec 0075: the decision's finding. Null on a decision made before it (its text is in outcome), and on
    // an open or withdrawn complaint.
    finding: ComplaintFinding | null;
    // The admin's note on the decision (required for UPHELD), or an old decision's whole text.
    outcome: string | null;
    decidedAt: string | null;
    decidedBy: string | null;
    withdrawnReason: string | null;
    withdrawnAt: string | null;
    withdrawnBy: string | null;
    // Spec 0078 (AC-7): when the words of this complaint were erased; the texts are then empty. Optional (`?`): an older
    // backend does not send it.
    textErasedAt?: string | null;
}

export interface ComplaintPagination {
    perPage: number;
    totalItems: number;
    totalPages: number;
    currentItems: number;
    currentPage: number;
    prevPage: number | null;
    nextPage: number | null;
}

export interface ComplaintAdminPageDto {
    data: ComplaintAdminDto[];
    pagination?: ComplaintPagination;
}

// A rider who accepted a delivery, to pick one when filing on a reassigned job (cross check 3).
export interface ComplaintDeliveryRiderDto {
    id: string;
    name: string;
}

export interface ComplaintCreateAdminInput {
    deliveryId: string;
    // One of LATE, RUDE, FOOD_DAMAGED, OTHER.
    category: ComplaintCategory;
    // Names who called in.
    text: string;
    // Needed only when more than one rider accepted the delivery.
    aboutCourierId?: string | null;
}

export interface ComplaintListAdminArgs {
    status?: ComplaintStatus;
    about?: ComplaintAbout;
    // Spec 0075: only decided complaints have one, so the page sends status DECIDED with it.
    finding?: ComplaintFinding;
    // Row 413: the complaints about one order, for its page.
    deliveryId?: string;
    page: number;
    perPage: number;
}

export class ComplaintApi extends runtime.BaseAPI {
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

    async list(args: ComplaintListAdminArgs, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminPageDto> {
        // A filter left out is not sent at all: the runtime would send the word "undefined".
        const query: runtime.HTTPQuery = { page: args.page, perPage: args.perPage };
        if (args.status) query.status = args.status;
        if (args.about) query.about = args.about;
        if (args.finding) query.finding = args.finding;
        // An empty id is sent as it is and finds nothing; left out, it would list every order's complaints.
        if (args.deliveryId !== undefined) query.deliveryId = args.deliveryId;
        const response = await this.request({ path: '/api/admin/v1/complaints', method: 'GET', headers: await this.authHeaders(), query }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminPageDto>(response).value();
    }

    async get(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminDto> {
        const response = await this.request({ path: `/api/admin/v1/complaints/${encodeURIComponent(id)}`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminDto>(response).value();
    }

    // Slice 2 (cross check 8): the photo's bytes, a JPEG with no metadata, through the admin route with the
    // bearer. The caller shows it as an object URL and revokes it when done.
    async photo(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<Blob> {
        const response = await this.request({ path: `/api/admin/v1/complaints/${encodeURIComponent(id)}/photo`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await response.blob();
    }

    async deliveryRiders(deliveryId: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintDeliveryRiderDto[]> {
        const response = await this.request({ path: `/api/admin/v1/complaints/delivery-riders/${encodeURIComponent(deliveryId)}`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintDeliveryRiderDto[]>(response).value();
    }

    async file(input: ComplaintCreateAdminInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminDto> {
        const response = await this.request({ path: '/api/admin/v1/complaints', method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminDto>(response).value();
    }

    // Spec 0075: a finding, and a note only when one was written (an empty note is left out of the body).
    async decide(id: string, finding: ComplaintFinding, outcome?: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminDto> {
        const body: { finding: ComplaintFinding; outcome?: string } = { finding };
        if (outcome) body.outcome = outcome;
        const response = await this.request({ path: `/api/admin/v1/complaints/${encodeURIComponent(id)}/decide`, method: 'POST', headers: await this.authHeaders(true), query: {}, body }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminDto>(response).value();
    }

    async withdraw(id: string, reason: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminDto> {
        const response = await this.request({ path: `/api/admin/v1/complaints/${encodeURIComponent(id)}/withdraw`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { reason } }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminDto>(response).value();
    }

    async replyForRider(id: string, text: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComplaintAdminDto> {
        const response = await this.request({ path: `/api/admin/v1/complaints/${encodeURIComponent(id)}/reply-for-rider`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { text } }, initOverrides);
        return await new runtime.JSONApiResponse<ComplaintAdminDto>(response).value();
    }
}

/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0078, AC-13 to AC-20): people's requests about their data.
 * /api/admin/v1/data-requests. Times arrive as ISO strings (UTC). The kinds and outcomes are plain strings in the
 * answers, so a value the backend adds later still shows (as itself).
 */

import * as runtime from '../runtime';

export type DataRequestKind = 'ACCESS' | 'ERASURE' | 'CORRECTION' | 'OBJECTION';
export type DataRequestSubjectKind = 'CUSTOMER' | 'RIDER' | 'RESTAURANT';
export type DataRequestStatus = 'OPEN' | 'CLOSED';
export type DataRequestOutcome = 'DONE' | 'PARTLY_DONE' | 'NOTHING_FOUND' | 'REFUSED' | 'WITHDRAWN';
export type DataRequestRefusalReason = 'IDENTITY_NOT_CONFIRMED' | 'KEPT_BY_LAW' | 'MEMBERSHIP_ACTIVE';
export type DataRequestBlock = 'UNDER_WAY' | 'OPEN_CASE' | 'MEMBERSHIP_ACTIVE' | 'RESTAURANT_ENABLED';
export type DataCopyFormat = 'pdf' | 'json';
export type DataCopyLanguage = 'el' | 'en';

export interface DataRequestAdminDto {
    id: string;
    kind: string;
    subjectKind: string;
    // Only while a customer request is open; the closing erases it.
    phone: string | null;
    courierId: string | null;
    partnerId: string | null;
    // The rider's name or the restaurant's; null for a customer.
    subjectName: string | null;
    // When the rider's or restaurant's name was erased for good; null while it has not been (row 296).
    subjectErasedAt?: string | null;
    // The language the person uses the app in, Greek for a customer (row 408). Missing from an older server.
    subjectLanguage?: 'el' | 'en';
    receivedAt: string;
    dueAt: string;
    identityConfirmedAt: string | null;
    status: string;
    outcome: string | null;
    refusalReason: string | null;
    closedAt: string | null;
    closedBy: string | null;
    createdAt: string;
}

export interface DataRequestPageAdminDto {
    data: DataRequestAdminDto[];
    total: number;
    page: number;
    perPage: number;
}

export interface DataRequestDueAdminDto {
    // Open requests due within 7 days.
    dueSoon: number;
    // Open requests past their due day.
    overdue: number;
}

export interface DataRequestActionAdminDto {
    action: string;
    admin: string | null;
    // Numbers only, by what they count.
    counts: Record<string, number> | null;
    createdAt: string;
}

export interface DataRequestDetailsAdminDto {
    request: DataRequestAdminDto;
    actions: DataRequestActionAdminDto[];
    // A customer's matching records, counted. Null for a rider or a restaurant, and once closed.
    matches: { deliveries: number; quotes: number; savedCustomers: number; complaintsAboutThem: number } | null;
    blocked: { reason: string; count: number }[];
    // Records erased, and records waiting for their delivery or case to end.
    records: { erased: number; waiting: number };
}

export interface DataRequestErasedAdminDto {
    erased: number;
    waiting: number;
}

export interface DataRequestOpenAdminInput {
    kind: DataRequestKind;
    subjectKind: DataRequestSubjectKind;
    phone?: string;
    courierId?: string;
    partnerId?: string;
    // YYYY-MM-DD, the day it arrived (Athens).
    receivedDay: string;
}

const BASE = '/api/admin/v1/data-requests';
const one = (id: string) => `${BASE}/${encodeURIComponent(id)}`;

export class DataRequestApi extends runtime.BaseAPI {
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

    async list(status: DataRequestStatus, page: number, perPage: number, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestPageAdminDto> {
        const response = await this.request({ path: BASE, method: 'GET', headers: await this.authHeaders(), query: { status, page, perPage } }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestPageAdminDto>(response).value();
    }

    async due(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestDueAdminDto> {
        const response = await this.request({ path: `${BASE}/due`, method: 'GET', headers: await this.authHeaders() }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestDueAdminDto>(response).value();
    }

    async open(input: DataRequestOpenAdminInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestAdminDto> {
        const response = await this.request({ path: BASE, method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestAdminDto>(response).value();
    }

    async details(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestDetailsAdminDto> {
        const response = await this.request({ path: one(id), method: 'GET', headers: await this.authHeaders() }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestDetailsAdminDto>(response).value();
    }

    async confirmIdentity(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestAdminDto> {
        const response = await this.request({ path: `${one(id)}/confirm-identity`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: {} }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestAdminDto>(response).value();
    }

    // The file's bytes; the caller saves it. Each download is recorded on the server.
    async copy(id: string, format: DataCopyFormat, language: DataCopyLanguage, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<Blob> {
        const response = await this.request({ path: `${one(id)}/export`, method: 'GET', headers: await this.authHeaders(), query: { format, language } }, initOverrides);
        return await response.blob();
    }

    async erase(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestErasedAdminDto> {
        const response = await this.request({ path: `${one(id)}/erase`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: { confirm: true } }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestErasedAdminDto>(response).value();
    }

    // A reason only with a refusal.
    async close(id: string, outcome: DataRequestOutcome, refusalReason: DataRequestRefusalReason | null, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<DataRequestAdminDto> {
        const body: { outcome: DataRequestOutcome; refusalReason?: DataRequestRefusalReason } = { outcome };
        if (refusalReason) body.refusalReason = refusalReason;
        const response = await this.request({ path: `${one(id)}/close`, method: 'POST', headers: await this.authHeaders(true), query: {}, body }, initOverrides);
        return await new runtime.JSONApiResponse<DataRequestAdminDto>(response).value();
    }
}

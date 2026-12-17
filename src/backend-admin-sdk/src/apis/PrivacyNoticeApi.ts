/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0078, AC-21 to AC-23): the three privacy notices, their drafts, approvals and versions.
 * /api/admin/v1/privacy-notices. Times arrive as ISO strings (UTC).
 */

import * as runtime from '../runtime';

export type PrivacyNoticeAudience = 'RIDER' | 'RESTAURANT' | 'CUSTOMER';

export interface PrivacyNoticeVersionAdminDto {
    id: string;
    audience: PrivacyNoticeAudience;
    // Markdown with its markers, such as {{privacyEmail}}, as stored.
    contentEl: string;
    contentEn: string;
    createdAt: string;
    // Sent back with a save or an approval, so a change by someone else meanwhile is refused (409 NOTICE_CHANGED).
    updatedAt: string;
    // Null on the draft.
    approvedAt: string | null;
    // "Name (login)"; null on the draft, or when that admin's account is gone.
    approvedBy: string | null;
    showAgain: boolean;
}

export interface PrivacyNoticeAudienceAdminDto {
    audience: PrivacyNoticeAudience;
    // The text being edited, private until approved; null when there is none.
    draft: PrivacyNoticeVersionAdminDto | null;
    // What readers see now; null before the first approval (readers then see the draft, labelled as one).
    published: PrivacyNoticeVersionAdminDto | null;
    // Every approved version, the newest first.
    versions: PrivacyNoticeVersionAdminDto[];
    // The version riders and restaurants are shown once; null before the first approval.
    showVersion: string | null;
}

export interface PrivacyNoticeMarkerAdminDto {
    // Written in a notice as {{name}}.
    name: string;
    // What readers see in its place now, in each language; '' when its setting is empty.
    el: string;
    en: string;
}

export interface PrivacyNoticesAdminDto {
    notices: PrivacyNoticeAudienceAdminDto[];
    markers: PrivacyNoticeMarkerAdminDto[];
}

export interface PrivacyNoticeDraftAdminInput {
    contentEl: string;
    contentEn: string;
    // The draft's updatedAt as the page read it; left out when the page had no draft.
    updatedAt?: string;
    // The approved version the page's text started from, null when none was; a newer approval since answers 409.
    basedOnVersionId?: string | null;
}

export interface PrivacyNoticeApproveAdminInput {
    draftId: string;
    updatedAt: string;
    showAgain: boolean;
}

const BASE = '/api/admin/v1/privacy-notices';

export class PrivacyNoticeApi extends runtime.BaseAPI {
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

    async list(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PrivacyNoticesAdminDto> {
        const response = await this.request({ path: BASE, method: 'GET', headers: await this.authHeaders() }, initOverrides);
        return await new runtime.JSONApiResponse<PrivacyNoticesAdminDto>(response).value();
    }

    async saveDraft(audience: PrivacyNoticeAudience, input: PrivacyNoticeDraftAdminInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PrivacyNoticeVersionAdminDto> {
        const response = await this.request({ path: `${BASE}/${audience}/draft`, method: 'PUT', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<PrivacyNoticeVersionAdminDto>(response).value();
    }

    async approve(audience: PrivacyNoticeAudience, input: PrivacyNoticeApproveAdminInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<PrivacyNoticeVersionAdminDto> {
        const response = await this.request({ path: `${BASE}/${audience}/approve`, method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<PrivacyNoticeVersionAdminDto>(response).value();
    }
}

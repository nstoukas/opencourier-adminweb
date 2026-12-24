/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0108): the dashboard's logins, for the Logins page. Admins only.
 * GET and POST /api/admin/v1/dashboard-logins, GET /{id}/changes, POST /{id}/close, POST /{id}/reopen { password },
 * PUT /{id}/role { role }, PUT /{id}/password { password } (204). A refusal is a coded sentence.
 */

import * as runtime from '../runtime';

export type DashboardRole = 'ADMIN' | 'DISPATCHER';

export type DashboardLoginChangeKind = 'CREATED' | 'CLOSED' | 'REOPENED' | 'ROLE_CHANGED' | 'PASSWORD_SET';

export interface DashboardLoginAdminDto {
    id: string;
    label: string;
    displayName: string | null;
    email: string | null;
    role: DashboardRole;
    // null while it is open.
    closedAt: string | null;
    isMe: boolean;
    // Such a login is listed, but can't be changed here.
    alsoRiderOrRestaurant: boolean;
}

export interface DashboardLoginChangeAdminDto {
    kind: DashboardLoginChangeKind;
    oldRole: DashboardRole | null;
    newRole: DashboardRole | null;
    actorLabel: string;
    createdAt: string;
}

export interface DashboardLoginCreateAdminInput {
    displayName: string;
    email: string;
    password: string;
    role: DashboardRole;
}

const basePath = '/api/admin/v1/dashboard-logins';

export class DashboardLoginApi extends runtime.BaseAPI {
    async list(): Promise<DashboardLoginAdminDto[]> {
        return (await this.send('GET', '')).value();
    }

    async create(input: DashboardLoginCreateAdminInput): Promise<DashboardLoginAdminDto> {
        return (await this.send('POST', '', input)).value();
    }

    async changes(id: string): Promise<DashboardLoginChangeAdminDto[]> {
        return (await this.send('GET', `/${encodeURIComponent(id)}/changes`)).value();
    }

    async close(id: string): Promise<void> {
        await this.send('POST', `/${encodeURIComponent(id)}/close`);
    }

    async reopen(id: string, password: string): Promise<void> {
        await this.send('POST', `/${encodeURIComponent(id)}/reopen`, { password });
    }

    async changeRole(id: string, role: DashboardRole): Promise<void> {
        await this.send('PUT', `/${encodeURIComponent(id)}/role`, { role });
    }

    async setPassword(id: string, password: string): Promise<void> {
        await this.send('PUT', `/${encodeURIComponent(id)}/password`, { password });
    }

    private async send(method: runtime.HTTPMethod, path: string, body?: object): Promise<runtime.JSONApiResponse<any>> {
        const headers: runtime.HTTPHeaders = {};
        if (body) headers['Content-Type'] = 'application/json';
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        return new runtime.JSONApiResponse<any>(await this.request({ path: `${basePath}${path}`, method, headers, body }));
    }
}

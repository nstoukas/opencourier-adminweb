/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0107): what admins did on deliveries, for the History page, and the admins its picker lists.
 * GET /api/admin/v1/delivery-events and GET /api/admin/v1/users/admins. The answer holds no total, on purpose (AC-11).
 */

import * as runtime from '../runtime';
import type { AdminLabelDto } from './AdminLabelsApi';
import { DeliveryEventAdminDto, DeliveryEventAdminDtoFromJSON } from '../models/DeliveryEventAdminDto';

export interface AdminHistoryEventDto extends DeliveryEventAdminDto {
    deliveryId: string;
    orderReference: string | null;
    partnerId: string | null;
    pickupBusinessName: string;
}

export interface AdminHistoryPageDto {
    events: AdminHistoryEventDto[];
    // Sent back as `cursor` for the older lines; null when there are none.
    nextCursor: string | null;
}

export interface AdminHistoryRequest {
    adminUserId?: string;
    // Athens days, YYYY-MM-DD, both included.
    from?: string;
    to?: string;
    cursor?: string;
}

// Spec 0108 (AC-12): the picker lists dispatchers and closed logins too.
export interface AdminAccountDto extends AdminLabelDto {
    closedAt?: string | null;
}

export class AdminHistoryApi extends runtime.BaseAPI {
    async getHistory(request: AdminHistoryRequest, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<AdminHistoryPageDto> {
        const query: runtime.HTTPQuery = {};
        if (request.adminUserId) query['adminUserId'] = request.adminUserId;
        if (request.from) query['from'] = request.from;
        if (request.to) query['to'] = request.to;
        if (request.cursor) query['cursor'] = request.cursor;
        const json = await this.get('/api/admin/v1/delivery-events', query, initOverrides);
        return {
            events: json['events'].map((event: any) => ({
                ...DeliveryEventAdminDtoFromJSON(event),
                deliveryId: event['deliveryId'],
                orderReference: event['orderReference'] ?? null,
                partnerId: event['partnerId'] ?? null,
                pickupBusinessName: event['pickupBusinessName'],
            })),
            nextCursor: json['nextCursor'] ?? null,
        };
    }

    async getAdmins(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<AdminAccountDto[]> {
        return this.get('/api/admin/v1/users/admins', {}, initOverrides);
    }

    private async get(path: string, query: runtime.HTTPQuery, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<any> {
        const headers: runtime.HTTPHeaders = {};
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        const response = await this.request({ path, method: 'GET', headers, query }, initOverrides);
        return new runtime.JSONApiResponse<any>(response).value();
    }
}

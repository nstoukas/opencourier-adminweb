/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0026, row 77): the co-op's weekly shift slots.
 * GET /api/admin/v1/shift-slots (?includeRemoved=true), POST, PATCH /{id}, DELETE /{id} (200 with the
 * removed slot), GET /{id}/changes. Times are minutes after midnight in Athens wall time.
 * Spec 0111 (row 415): GET /api/admin/v1/shifts/coming, and GET, PUT, DELETE /{id}/dates/{date}.
 */

import * as runtime from '../runtime';

export interface ShiftSlotAdminDto {
    id: string;
    // ISO weekday: 1 Monday to 7 Sunday.
    weekday: number;
    startMinute: number;
    // 1440 is 24:00.
    endMinute: number;
    riderCap: number;
    // The fewest riders wanted; null for no minimum. Missing from a backend older than spec 0111.
    minRiders?: number | null;
    createdAt: string;
    updatedAt: string;
    removedAt: string | null;
}

export interface ShiftSlotFieldsAdmin {
    weekday: number;
    startMinute: number;
    endMinute: number;
    riderCap: number;
    // Missing in changes recorded before spec 0111.
    minRiders?: number | null;
}

// One date of a slot, as a DATE_CHANGED or DATE_RESTORED change holds it (spec 0111).
export interface ShiftDateValuesAdmin {
    // YYYY-MM-DD in Athens.
    date: string;
    startMinute: number;
    endMinute: number;
    closed: boolean;
    // Null: the slot's own limit, or closed.
    riderCap: number | null;
    note: string | null;
}

export type ShiftSlotChangeAction = 'CREATED' | 'UPDATED' | 'REMOVED' | 'DATE_CHANGED' | 'DATE_RESTORED';

export interface ShiftSlotChangeAdminDto {
    id: string;
    action: ShiftSlotChangeAction;
    changedByUserId: string;
    // A slot's fields, or for the two DATE_ actions one date's values.
    before: ShiftSlotFieldsAdmin | ShiftDateValuesAdmin | null;
    after: ShiftSlotFieldsAdmin | ShiftDateValuesAdmin | null;
    createdAt: string;
}

export interface ComingShiftRiderAdminDto {
    courierId: string;
    name: string;
    swapOffered: boolean;
    // The booking's own times, only when they are not the shift's.
    ownTimes: { startTime: string; endTime: string } | null;
}

export type ShiftCover = 'EMPTY' | 'BELOW_MINIMUM';

export interface ComingShiftAdminDto {
    shiftSlotId: string;
    date: string;
    startsAt: string;
    endsAt: string;
    // Athens clock text, "18:00".
    startTime: string;
    endTime: string;
    started: boolean;
    // False: the slot was removed or moved to another weekday, and riders are still booked.
    onSchedule: boolean;
    closed: boolean;
    note: string | null;
    // On this date; usualRiderCap is the weekly slot's.
    riderCap: number;
    usualRiderCap: number;
    minRiders: number | null;
    placesTaken: number;
    placesFree: number;
    cover: ShiftCover | null;
    // When this date was last changed; null when it is as usual.
    changeSeen: string | null;
    riders: ComingShiftRiderAdminDto[];
}

export interface LaterDateChangeAdminDto {
    shiftSlotId: string;
    date: string;
    startTime: string;
    endTime: string;
    closed: boolean;
    riderCap: number;
    usualRiderCap: number;
    note: string | null;
    changeSeen: string;
}

export interface ComingShiftsAdminDto {
    serverNow: string;
    shifts: ComingShiftAdminDto[];
    laterChanges: LaterDateChangeAdminDto[];
}

export interface ShiftDateChangeAdminDto {
    shiftSlotId: string;
    date: string;
    closed: boolean;
    riderCap: number | null;
    note: string | null;
    // Sent back as `seen`, so a save over another admin's change is refused.
    updatedAt: string;
}

export interface ShiftOnDateAdminDto {
    startsAt: string;
    endsAt: string;
    usualRiderCap: number;
    minRiders: number | null;
    started: boolean;
    reopenBlocked: boolean;
    riders: { courierId: string; name: string }[];
    change: ShiftDateChangeAdminDto | null;
}

export interface ShiftDateChangeAdminInput {
    closed: boolean;
    riderCap: number | null;
    note: string | null;
    seen: string | null;
}

const basePath = '/api/admin/v1/shift-slots';
const comingPath = '/api/admin/v1/shifts/coming';

function datePath(id: string, date: string): string {
    return `${basePath}/${encodeURIComponent(id)}/dates/${encodeURIComponent(date)}`;
}

export class ShiftSlotApi extends runtime.BaseAPI {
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

    async list(includeRemoved = false, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftSlotAdminDto[]> {
        const query: runtime.HTTPQuery = includeRemoved ? { includeRemoved: 'true' } : {};
        const response = await this.request({ path: basePath, method: 'GET', headers: await this.authHeaders(), query }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftSlotAdminDto[]>(response).value();
    }

    async create(input: ShiftSlotFieldsAdmin, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftSlotAdminDto> {
        const response = await this.request({ path: basePath, method: 'POST', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftSlotAdminDto>(response).value();
    }

    async update(id: string, input: Partial<ShiftSlotFieldsAdmin>, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftSlotAdminDto> {
        const response = await this.request({ path: `${basePath}/${encodeURIComponent(id)}`, method: 'PATCH', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftSlotAdminDto>(response).value();
    }

    async remove(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftSlotAdminDto> {
        const response = await this.request({ path: `${basePath}/${encodeURIComponent(id)}`, method: 'DELETE', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftSlotAdminDto>(response).value();
    }

    async changes(id: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftSlotChangeAdminDto[]> {
        const response = await this.request({ path: `${basePath}/${encodeURIComponent(id)}/changes`, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftSlotChangeAdminDto[]>(response).value();
    }

    async coming(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ComingShiftsAdminDto> {
        const response = await this.request({ path: comingPath, method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ComingShiftsAdminDto>(response).value();
    }

    async onDate(id: string, date: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftOnDateAdminDto> {
        const response = await this.request({ path: datePath(id, date), method: 'GET', headers: await this.authHeaders(), query: {} }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftOnDateAdminDto>(response).value();
    }

    async changeDate(id: string, date: string, input: ShiftDateChangeAdminInput, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<ShiftDateChangeAdminDto> {
        const response = await this.request({ path: datePath(id, date), method: 'PUT', headers: await this.authHeaders(true), query: {}, body: input }, initOverrides);
        return await new runtime.JSONApiResponse<ShiftDateChangeAdminDto>(response).value();
    }

    // 204, nothing to read.
    async undoDate(id: string, date: string, seen: string, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<void> {
        await this.request({ path: datePath(id, date), method: 'DELETE', headers: await this.authHeaders(), query: { seen } }, initOverrides);
    }
}

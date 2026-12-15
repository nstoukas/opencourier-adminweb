/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0078, AC-3 and AC-12): how the jobs that erase personal data on their own are doing.
 * GET /api/admin/v1/retention-runs. Times arrive as ISO strings (UTC).
 */

import * as runtime from '../runtime';

export interface RetentionJobAdminDto {
    // The job's name. A plain string, so a job the backend adds later still shows.
    job: string;
    // Null: it has never succeeded.
    lastSuccessAt: string | null;
    // How many records the last success erased.
    lastErasedCount: number | null;
    // No success for 48 hours.
    warning: boolean;
}

export interface RetentionRunsAdminDto {
    jobs: RetentionJobAdminDto[];
    // True when any job warns.
    warning: boolean;
    // Ended deliveries past the period that keep their customer until an open case closes.
    deliveriesWaitingOnCase: { count: number; oldestEndedAt: string | null };
}

export class RetentionRunApi extends runtime.BaseAPI {
    async get(initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<RetentionRunsAdminDto> {
        const headers: runtime.HTTPHeaders = {};
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        const response = await this.request({ path: '/api/admin/v1/retention-runs', method: 'GET', headers }, initOverrides);
        return await new runtime.JSONApiResponse<RetentionRunsAdminDto>(response).value();
    }
}

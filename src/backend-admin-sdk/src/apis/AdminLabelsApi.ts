/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (row 255): who an admin user id is. GET /api/admin/v1/users/admin-labels?ids=a,b answers each admin
 * among the ids with their label (email, else username, else the id: the spec 0036 rule). Ids that are not an
 * admin's are left out; at most 100 ids per ask.
 */

import * as runtime from '../runtime';

export interface AdminLabelDto {
    id: string;
    label: string;
}

export class AdminLabelsApi extends runtime.BaseAPI {
    async getAdminLabels(ids: string[], initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<AdminLabelDto[]> {
        const headers: runtime.HTTPHeaders = {};
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        const response = await this.request(
            { path: '/api/admin/v1/users/admin-labels', method: 'GET', headers, query: { ids: ids.join(',') } },
            initOverrides
        );
        return await new runtime.JSONApiResponse<AdminLabelDto[]>(response).value();
    }
}

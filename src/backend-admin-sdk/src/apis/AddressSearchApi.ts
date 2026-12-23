/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0105, AC-1): a search in the co-op's own address service. GET /api/admin/v1/address-search.
 */

import * as runtime from '../runtime';

// The parts of one address, as the address service names them. Any of them can be missing.
export interface AddressPartsAdminDto {
    house_number?: string;
    road?: string;
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    state?: string;
    postcode?: string;
    country_code?: string;
}

export interface AddressSearchResultAdminDto {
    place_id: number;
    // Both as text.
    lat: string;
    lon: string;
    // The whole address on one line.
    display_name: string;
    address: AddressPartsAdminDto;
}

export class AddressSearchApi extends runtime.BaseAPI {
    async search(requestParameters: { q: string }, initOverrides?: RequestInit | runtime.InitOverrideFunction): Promise<AddressSearchResultAdminDto[]> {
        const headers: runtime.HTTPHeaders = {};
        if (this.configuration && this.configuration.accessToken) {
            const tokenString = await this.configuration.accessToken('bearer', []);
            if (tokenString) {
                headers['Authorization'] = `Bearer ${tokenString}`;
            }
        }
        const response = await this.request({ path: '/api/admin/v1/address-search', method: 'GET', headers, query: { q: requestParameters.q } }, initOverrides);
        return await new runtime.JSONApiResponse<AddressSearchResultAdminDto[]>(response).value();
    }
}

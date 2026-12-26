/* tslint:disable */
/* eslint-disable */
/**
 * Hand edited (spec 0112): the harsh weather supplement.
 * GET /api/admin/v1/weather-supplement, GET .../periods, POST (switch on), PUT .../{id}/end-time, POST .../{id}/end.
 * Times arrive as ISO strings (UTC); the UI shows them in Athens time.
 */

import * as runtime from '../runtime';
import type { LocalDateTimeAdminInput } from './DispatchStopApi';

export type HarshWeather = 'RAIN' | 'WIND' | 'COLD_SNOW' | 'HEAT' | 'OTHER';

export interface WeatherSupplementPeriodAdminDto {
    id: string;
    weather: HarshWeather;
    percent: number;
    startsAt: string;
    // The planned end; null means until an admin switches it off.
    endsAt: string | null;
    // Set only when an admin switched it off. A period that ended at its planned end keeps null here.
    endedAt: string | null;
    // Names, as the dashboard shows an admin.
    startedBy: string;
    endedBy: string | null;
    endChanges: { at: string; from: string | null; to: string | null; by: string }[];
}

export interface WeatherSupplementAdminDto {
    // The percentage in the settings, which the next period starts with.
    percentSetting: number;
    current: WeatherSupplementPeriodAdminDto | null;
}

export interface WeatherSupplementSwitchOnAdminInput {
    weather: HarshWeather;
    endsOn: LocalDateTimeAdminInput | null;
}

const basePath = '/api/admin/v1/weather-supplement';

export class WeatherSupplementApi extends runtime.BaseAPI {
    // `T` is the shape of the answer, named by each method below.
    private async send<T>(method: runtime.HTTPMethod, path: string, body?: object): Promise<T> {
        const headers: runtime.HTTPHeaders = {};
        const token = await this.configuration?.accessToken?.('bearer', []);
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (body) headers['Content-Type'] = 'application/json';
        const response = await this.request({ path: `${basePath}${path}`, method, headers, query: {}, body });
        return await new runtime.JSONApiResponse<T>(response).value();
    }

    async current(): Promise<WeatherSupplementAdminDto> {
        return this.send('GET', '');
    }

    // The latest 50, the one that is on included.
    async periods(): Promise<WeatherSupplementPeriodAdminDto[]> {
        return this.send('GET', '/periods');
    }

    async switchOn(input: WeatherSupplementSwitchOnAdminInput): Promise<WeatherSupplementPeriodAdminDto> {
        return this.send('POST', '', input);
    }

    // `endsOn: null` takes the end time away. The field must always be sent.
    async changeEnd(id: string, endsOn: LocalDateTimeAdminInput | null): Promise<WeatherSupplementPeriodAdminDto> {
        return this.send('PUT', `/${encodeURIComponent(id)}/end-time`, { endsOn });
    }

    async switchOff(id: string): Promise<WeatherSupplementPeriodAdminDto> {
        return this.send('POST', `/${encodeURIComponent(id)}/end`);
    }
}

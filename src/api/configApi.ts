import {
  DispatchSettingsAdminDto,
  InstanceConfigSettingsAdminInput,
  InstanceConfigSettingsDto,
  InstanceConfigSettingsOptionsDto,
} from "../backend-admin-sdk";
import { Tags } from "@/api/utils/tags";
import { api as baseApi, prepareAdminSdk } from ".";
import { AppState } from "@/redux/store";
import { handleBackendError } from "./utils/api";

export const configApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    getInstanceConfig: build.query<InstanceConfigSettingsDto, any>({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth;
          const sdk = prepareAdminSdk(accessToken || "");
          const data = await sdk.config().getInstanceConfig();
          return { data };
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          };
        }
      },
      providesTags: [Tags.config],
    }),
    // Spec 0108 (AC-8): the few settings the dispatch pages need. A dispatcher may not read the full ones above.
    getDispatchSettings: build.query<DispatchSettingsAdminDto, void>({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth;
          const sdk = prepareAdminSdk(accessToken || "");
          const data = await sdk.config().getDispatchSettings();
          return { data };
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          };
        }
      },
      providesTags: [Tags.config],
    }),
    getInstanceConfigOptions: build.query<
      InstanceConfigSettingsOptionsDto,
      any
    >({
      queryFn: async (_, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth;
          const sdk = prepareAdminSdk(accessToken || "");
          const data = await sdk.config().getInstanceConfigOptions();
          return { data };
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          };
        }
      },
      providesTags: [Tags.config],
    }),
    setInstanceConfig: build.mutation<
      InstanceConfigSettingsDto,
      InstanceConfigSettingsAdminInput
    >({
      queryFn: async (
        instanceConfigSettingsAdminInput: InstanceConfigSettingsAdminInput,
        api,
      ) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth;
          const sdk = prepareAdminSdk(accessToken || "");
          const data = await sdk
            .config()
            .setInstanceConfig({ instanceConfigSettingsAdminInput });
          return { data };
        } catch (error) {
          return {
            error: handleBackendError(error, api),
          };
        }
      },
      // A save also adds rows to the settings record (spec 0038).
      // The harsh weather panel shows the percentage set (spec 0112).
      invalidatesTags: [Tags.config, Tags.settingChanges, Tags.weatherSupplement],
    }),
  }),
});

export const {
  useGetDispatchSettingsQuery,
  useGetInstanceConfigQuery,
  useGetInstanceConfigOptionsQuery,
  useSetInstanceConfigMutation,
} = configApi;

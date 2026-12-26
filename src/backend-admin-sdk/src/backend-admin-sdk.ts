import { BaseAPI, Configuration, ConfigurationParameters, ResponseError } from './runtime'
import { AddressSearchApi, AdminHistoryApi, AdminLabelsApi, AuthApi, ChatApi, ComplaintApi, ConfigApi, CourierApi, CourierSettingsApi, DashboardLoginApi, DeliveriesApi, DispatchBoardApi, DispatchStopApi, LocationsApi, PartnerApi, PartnerChargeApi, RemovalRequestApi, ReviewRequestApi, SavedCustomersApi, CourierAccountApi, ShiftOfflineEventApi, AddressNoteApi, StatementApi, SplitRequestApi, RetentionRunApi, DataRequestApi, PrivacyNoticeApi, ShiftSlotApi, SosApi, TimeWorkedApi, WeatherSupplementApi } from "./apis";
import { ApiError } from './errors'

// The answers that are files, not JSON: their bytes must reach the caller untouched.
const FILE_CONTENT_TYPE = /^(image\/|application\/pdf|text\/csv|application\/octet-stream)/i

export class BackendAdminSdk {
  private apis: { [name: string]: BaseAPI } = {}
  private readonly params: ConfigurationParameters
  private readonly configuration: Configuration

  constructor(params: ConfigurationParameters) {
    this.params = {
      ...params,
      middleware: [
        ...(params.middleware || []),
        {
          onError: async (ctx) => {
            if (ctx.response) {
              const body = await ctx.response.json()
              if (typeof body === 'object' && body !== null && body.error && body.result) {
                if (Array.isArray(body.result)) {
                  throw this.convertApiError(body.result[0])
                }
                throw this.convertApiError(body.result)
              }
              if (ctx.response.status === 401) {
                throw new ApiError('UNAUTHORIZED', 'Unauthorized', 401)
              }
              if (ctx.response.status === 403) {
                throw new ApiError('FORBIDDEN', 'Forbidden', 403)
              }
            }
          },
          post: async (ctx) => {
            if (ctx.response.status !== 204) {
              const contentType = ctx.response.headers.get('Content-Type') ?? ''
              // A file (a complaint photo, spec 0052; a statement PDF or CSV, spec 0050) is passed on as it
              // came. Before this line every non JSON answer became "{}", so those files arrived as 2 bytes.
              if (ctx.response.ok && FILE_CONTENT_TYPE.test(contentType)) {
                return ctx.response
              }
              if (!contentType.includes('application/json')) {
                // An error page from a proxy in front of the backend (502, 504) keeps its status, so the caller's
                // own error handling runs. As "{}" with status 200 it read as success (row 407).
                if (!ctx.response.ok) {
                  return ctx.response
                }
                // The backend sends either nothing or JSON. Words of any other kind with a success status are some
                // other server's page, so the act may never have happened (row 408). An admin route must therefore never
                // answer a bare word or number: Nest sends those as text/html.
                if ((await ctx.response.text()).trim() !== '') {
                  throw new ResponseError(ctx.response, 'The answer is not from the co-op server')
                }
                return new Response(JSON.stringify({}), ctx.init)
              }
              const body = await ctx.response.json()
              if (typeof body === 'object' && body !== null) {
                if (body.error && body.result) {
                  if (Array.isArray(body.result)) {
                    throw this.convertApiError(body.result[0])
                  }
                  throw this.convertApiError(body.result)
                }
                if (ctx.response.status === 401) {
                  throw new ApiError('UNAUTHORIZED', 'Unauthorized', 401)
                }
                if (ctx.response.status === 403) {
                  throw new ApiError('FORBIDDEN', 'Forbidden', 403)
                }
                if (body.result) {
                  return new Response(JSON.stringify(body.result), ctx.init)
                }
              }
            }
          },
        },
      ],
    }
    this.configuration = new Configuration(this.params)
  }

  auth(): AuthApi {
    return this.getOrCreateApi(AuthApi)
  }

  deliveries(): DeliveriesApi {
    return this.getOrCreateApi(DeliveriesApi)
  }

  couriers(): CourierApi {
    return this.getOrCreateApi(CourierApi)
  }

  // Row 255: who an admin user id is, for records that keep only the id.
  adminLabels(): AdminLabelsApi {
    return this.getOrCreateApi(AdminLabelsApi)
  }

  // What admins did on deliveries, and the admins to filter by (spec 0107).
  adminHistory(): AdminHistoryApi {
    return this.getOrCreateApi(AdminHistoryApi)
  }

  // Who can sign in to this dashboard (spec 0108).
  dashboardLogins(): DashboardLoginApi {
    return this.getOrCreateApi(DashboardLoginApi)
  }

  // Stopping dispatch for heat or a storm (spec 0014).
  dispatchStops(): DispatchStopApi {
    return this.getOrCreateApi(DispatchStopApi)
  }

  // The harsh weather supplement (spec 0112).
  weatherSupplement(): WeatherSupplementApi {
    return this.getOrCreateApi(WeatherSupplementApi)
  }

  // The co-op's weekly shift slots (spec 0026).
  shiftSlots(): ShiftSlotApi {
    return this.getOrCreateApi(ShiftSlotApi)
  }

  // The Split requests queue (spec 0047).
  splitRequests(): SplitRequestApi {
    return this.getOrCreateApi(SplitRequestApi)
  }

  // A rider's monthly statements (spec 0050).
  statements(): StatementApi {
    return this.getOrCreateApi(StatementApi)
  }

  // Rider account upkeep (spec 0051).
  courierAccount(): CourierAccountApi {
    return this.getOrCreateApi(CourierAccountApi)
  }

  // Offline during a booked shift, to follow up in person (spec 0049).
  shiftOfflineEvents(): ShiftOfflineEventApi {
    return this.getOrCreateApi(ShiftOfflineEventApi)
  }

  // Riders' notes about places (spec 0053).
  addressNotes(): AddressNoteApi {
    return this.getOrCreateApi(AddressNoteApi)
  }

  // Riders' SOS incidents (spec 0022).
  sos(): SosApi {
    return this.getOrCreateApi(SosApi)
  }

  dispatchBoard(): DispatchBoardApi {
    return this.getOrCreateApi(DispatchBoardApi)
  }

  // A rider's request to come off an order, and the co-op's reasons (spec 0035).
  removalRequests(): RemovalRequestApi {
    return this.getOrCreateApi(RemovalRequestApi)
  }

  // Dispatch's chat inbox (spec 0034, chat).
  chat(): ChatApi {
    return this.getOrCreateApi(ChatApi)
  }

  // What each restaurant owes, and bills made by hand (spec 0036).
  partnerCharges(): PartnerChargeApi {
    return this.getOrCreateApi(PartnerChargeApi)
  }

  // Riders' review requests and the settings record (spec 0038).
  reviewRequests(): ReviewRequestApi {
    return this.getOrCreateApi(ReviewRequestApi)
  }

  // Complaints both ways, with no ratings (spec 0052).
  complaints(): ComplaintApi {
    return this.getOrCreateApi(ComplaintApi)
  }

  // A rider's time worked and the co-op totals (spec 0040).
  timeWorked(): TimeWorkedApi {
    return this.getOrCreateApi(TimeWorkedApi)
  }

  partners(): PartnerApi {
    return this.getOrCreateApi(PartnerApi)
  }

  // A restaurant's saved customers (spec 0005).
  // How the jobs that erase personal data are doing (spec 0078).
  retentionRuns(): RetentionRunApi {
    return this.getOrCreateApi(RetentionRunApi)
  }

  // Spec 0078 (AC-13 to AC-20): people's requests about their data.
  dataRequests(): DataRequestApi {
    return this.getOrCreateApi(DataRequestApi)
  }

  // Spec 0078 (AC-21 to AC-23): the three privacy notices.
  privacyNotices(): PrivacyNoticeApi {
    return this.getOrCreateApi(PrivacyNoticeApi)
  }

  savedCustomers(): SavedCustomersApi {
    return this.getOrCreateApi(SavedCustomersApi)
  }

  courierSettings(): CourierSettingsApi {
    return this.getOrCreateApi(CourierSettingsApi)
  }

  locations(): LocationsApi {
    return this.getOrCreateApi(LocationsApi)
  }

  addressSearch(): AddressSearchApi {
    return this.getOrCreateApi(AddressSearchApi)
  }

  config(): ConfigApi {
    return this.getOrCreateApi(ConfigApi)
  }

  private getOrCreateApi<T extends BaseAPI>(apiClass: { new (config: Configuration): T }): T {
    if (!this.apis[apiClass.name]) {
      this.apis[apiClass.name] = new apiClass(this.configuration)
    }
    return this.apis[apiClass.name] as T
  }

  private convertApiError(errorObject: any) {
    if (this.isApiError(errorObject)) {
      // A bill's 409 names the charges another bill already covers (spec 0036, AC-6).
      const alreadyBilled = Array.isArray(errorObject.alreadyBilled) ? errorObject.alreadyBilled : undefined
      // An assignment past a full box names both numbers for the confirm dialog (spec 0043, AC-6).
      const boxUnits =
        typeof errorObject.heldUnits === 'number' && typeof errorObject.deliveryUnits === 'number'
          ? { heldUnits: errorObject.heldUnits, deliveryUnits: errorObject.deliveryUnits }
          : undefined
      // A refusal's numbers for its translated sentence (spec 0054, AC-6), e.g. { heldUnits, deliveryUnits }.
      const params =
        typeof errorObject.params === 'object' && errorObject.params !== null && !Array.isArray(errorObject.params)
          ? (errorObject.params as Record<string, unknown>)
          : undefined
      // A finish for the rider that lost its race says whether it had already set the rider Offline (spec 0055, AC-7).
      const riderSetOffline = typeof errorObject.riderSetOffline === 'boolean' ? errorObject.riderSetOffline : undefined
      // The same for a bill that names waived charges (spec 0110, AC-13).
      const waived = Array.isArray(errorObject.waived) ? errorObject.waived : undefined
      return new ApiError(
        errorObject.code,
        errorObject.message,
        errorObject.statusCode,
        alreadyBilled,
        boxUnits,
        params,
        riderSetOffline,
        waived,
      )
    }
    return new Error(errorObject)
  }

  private isApiError<T extends { code?: string; message?: string; statusCode?: number }>(error: T): boolean {
    return (
      typeof error.code === 'string' &&
      (typeof error.message === 'string' || Array.isArray(error.message)) &&
      typeof error.statusCode === 'number'
    )
  }
}

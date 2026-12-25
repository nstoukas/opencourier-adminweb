import type {
  ComingShiftsAdminDto,
  ShiftDateChangeAdminDto,
  ShiftDateChangeAdminInput,
  ShiftOnDateAdminDto,
  ShiftSlotAdminDto,
  ShiftSlotChangeAdminDto,
  ShiftSlotFieldsAdmin,
} from '../backend-admin-sdk'
import { Tags } from '@/api/utils/tags'
import { api as baseApi, prepareAdminSdk } from '.'
import { AppState } from '@/redux/store'
import { handleBackendError } from './utils/api'

// The co-op's weekly shift slots (spec 0026, row 77).
export const shiftSlotApi = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    // The current slots, or with `includeRemoved` the removed ones too.
    getShiftSlots: build.query<ShiftSlotAdminDto[], { includeRemoved: boolean }>({
      queryFn: async ({ includeRemoved }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().list(includeRemoved)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.shiftSlots],
    }),
    // One slot's record, newest first.
    getShiftSlotChanges: build.query<ShiftSlotChangeAdminDto[], { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().changes(id)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.shiftSlots],
    }),
    createShiftSlot: build.mutation<ShiftSlotAdminDto, ShiftSlotFieldsAdmin>({
      queryFn: async (input, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().create(input)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.shiftSlots, Tags.settingChanges],
    }),
    updateShiftSlot: build.mutation<ShiftSlotAdminDto, { id: string; input: Partial<ShiftSlotFieldsAdmin> }>({
      queryFn: async ({ id, input }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().update(id, input)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.shiftSlots, Tags.settingChanges],
    }),
    removeShiftSlot: build.mutation<ShiftSlotAdminDto, { id: string }>({
      queryFn: async ({ id }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().remove(id)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.shiftSlots, Tags.settingChanges],
    }),
    // Spec 0111: who is booked on each coming shift, and the changed dates after them.
    getComingShifts: build.query<ComingShiftsAdminDto, void>({
      queryFn: async (_arg, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().coming()
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      providesTags: [Tags.shiftSlots],
    }),
    // One date of one slot, as the date dialog opens it.
    getShiftOnDate: build.query<ShiftOnDateAdminDto, { id: string; date: string }>({
      queryFn: async ({ id, date }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().onDate(id, date)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      // The dialog asks again itself after a 409, so a save elsewhere never swaps what it shows while it is open. Not
      // kept once it closes, so opening it again never starts from an old answer.
      keepUnusedDataFor: 0,
    }),
    changeShiftDate: build.mutation<
      ShiftDateChangeAdminDto,
      { id: string; date: string; input: ShiftDateChangeAdminInput }
    >({
      queryFn: async ({ id, date, input }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          const data = await prepareAdminSdk(accessToken || '').shiftSlots().changeDate(id, date, input)
          return { data }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.shiftSlots, Tags.settingChanges],
    }),
    // 204: `{ data: null }`, since RTK Query logs an error for `{ data: undefined }`.
    undoShiftDate: build.mutation<null, { id: string; date: string; seen: string }>({
      queryFn: async ({ id, date, seen }, api) => {
        try {
          const { accessToken } = (api.getState() as AppState).auth
          await prepareAdminSdk(accessToken || '').shiftSlots().undoDate(id, date, seen)
          return { data: null }
        } catch (error) {
          return { error: handleBackendError(error, api) }
        }
      },
      invalidatesTags: [Tags.shiftSlots, Tags.settingChanges],
    }),
  }),
})

// After a 409 (another admin changed or removed the slot) nothing was saved, so RTK Query refreshes
// nothing by itself: the dialogs call this to read the slots again (row 77 review).
export const refreshShiftSlots = () => shiftSlotApi.util.invalidateTags([Tags.shiftSlots])

// True for the backend's 409 "This slot just changed. Look again."
export function isShiftSlotConflict(err: unknown): boolean {
  return (err as { statusCode?: number } | undefined)?.statusCode === 409
}

export const {
  useGetShiftSlotsQuery,
  useGetShiftSlotChangesQuery,
  useCreateShiftSlotMutation,
  useUpdateShiftSlotMutation,
  useRemoveShiftSlotMutation,
  useGetComingShiftsQuery,
  useGetShiftOnDateQuery,
  useChangeShiftDateMutation,
  useUndoShiftDateMutation,
} = shiftSlotApi

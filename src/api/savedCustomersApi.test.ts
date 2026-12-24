import { configureStore } from '@reduxjs/toolkit'
import { prepareAdminSdk } from '.'
import { savedCustomersApi } from './savedCustomersApi'
import { authSlice } from '@/modules/auth/slices/authSlice'

jest.mock('.', () => ({ ...jest.requireActual('.'), prepareAdminSdk: jest.fn() }))

// Row 402: a delete answers with nothing. RTK Query logs an error for `data: undefined`, so it is null.
describe('deletePartnerCustomer (row 402)', () => {
  it('answers null and logs no console error', async () => {
    const deleteCustomer = jest.fn().mockResolvedValue(undefined)
    ;(prepareAdminSdk as jest.Mock).mockReturnValue({ savedCustomers: () => ({ deleteCustomer }) })
    const logged = jest.spyOn(console, 'error').mockImplementation(() => {})
    const store = configureStore({
      reducer: { [savedCustomersApi.reducerPath]: savedCustomersApi.reducer, [authSlice.name]: authSlice.reducer },
      middleware: (get) => get({ serializableCheck: false, immutableCheck: false }).concat(savedCustomersApi.middleware),
      preloadedState: { auth: { accessToken: 'admin-token' } },
    })

    const result = await store.dispatch(
      savedCustomersApi.endpoints.deletePartnerCustomer.initiate({ partnerId: 'p-1', id: 'c-1' }),
    )

    expect(deleteCustomer).toHaveBeenCalledWith({ partnerId: 'p-1', id: 'c-1' })
    expect(result).toEqual({ data: null })
    expect(logged).not.toHaveBeenCalled()
    logged.mockRestore()
  })
})

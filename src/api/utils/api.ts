import { BaseQueryApi } from '@reduxjs/toolkit/query'
import { api as baseApi } from '..'
import { setAccessToken } from '@/modules/auth/slices/authSlice'
import { disconnectChatLive } from '@/modules/chat/chatLive'

export const handleBackendError = (error: any, api: BaseQueryApi) => {
  if (error.statusCode === 401) {
    api.dispatch(setAccessToken(null))
    // authApi is this same object with its endpoints added; importing it here would be an import loop.
    api.dispatch(baseApi.util.resetApiState())
    // The chat's live connection was opened with the expired token: close it (spec 0034).
    disconnectChatLive()
  }
  return error
}

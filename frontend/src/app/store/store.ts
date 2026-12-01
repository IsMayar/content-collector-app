import clientAccessReducer, {
  clientAccessUnavailable,
} from '@/features/client/store/clientAccessSlice'
import {
  clearPrivateCaches,
  refreshIdentity,
} from '@/features/auth/store/session'
import authReducer, {
  identityReceived,
  accessRejected,
  signedOut,
  anonymousBootstrap,
} from '@/features/auth/store/authSlice'
import type { AuthState } from '@/features/auth/types/auth.types'
import { agencyApi } from '@/services/api/baseApi'
import { clientApi } from '@/services/api/clientApi'
import { workspaceApi } from '@/services/api/resourceApi'
import { configureStore, createListenerMiddleware } from '@reduxjs/toolkit'
import { setupListeners } from '@reduxjs/toolkit/query'

export const createAppStore = () => {
  const sessionListener = createListenerMiddleware()
  sessionListener.startListening({
    matcher: workspaceApi.endpoints.command.matchFulfilled,
    effect: (action, api) => {
      const { url, method } = action.meta.arg.originalArgs
      if (
        method === 'POST' &&
        /\/delete-request$|\/deletion-request$/.test(url)
      ) {
        api.dispatch(clearPrivateCaches())
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('collector-session')
          channel.postMessage('private-data-changed')
          channel.close()
        }
      }
    },
  })
  sessionListener.startListening({
    actionCreator: signedOut,
    effect: (_action, api) => {
      api.dispatch(clearPrivateCaches())
    },
  })
  sessionListener.startListening({
    actionCreator: anonymousBootstrap,
    effect: (_action, api) => {
      api.dispatch(agencyApi.util.resetApiState())
    },
  })
  sessionListener.startListening({
    actionCreator: identityReceived,
    effect: (_action, api) => {
      const previous = (api.getOriginalState() as { auth: AuthState }).auth
      const current = (api.getState() as { auth: AuthState }).auth
      if (
        previous.user &&
        (previous.user.id !== current.user?.id ||
          JSON.stringify(previous.memberships) !==
            JSON.stringify(current.memberships))
      ) {
        api.dispatch(agencyApi.util.resetApiState())
        api.dispatch(clientApi.util.resetApiState())
      }
    },
  })
  sessionListener.startListening({
    actionCreator: accessRejected,
    effect: (_action, api) => {
      const dispatch = api.dispatch as typeof store.dispatch
      void dispatch(refreshIdentity())
    },
  })
  sessionListener.startListening({
    predicate: (action) =>
      (action.type === `${clientApi.reducerPath}/executeQuery/rejected` ||
        action.type === `${clientApi.reducerPath}/executeMutation/rejected`) &&
      (action as { payload?: { status?: unknown } }).payload?.status === 401,
    effect: (_action, api) => {
      api.dispatch(clientAccessUnavailable())
    },
  })
  sessionListener.startListening({
    actionCreator: clientAccessUnavailable,
    effect: (_action, api) => {
      api.dispatch(clientApi.util.resetApiState())
    },
  })
  return configureStore({
    devTools: false,
    reducer: {
      auth: authReducer,
      clientAccess: clientAccessReducer,
      [agencyApi.reducerPath]: agencyApi.reducer,
      [clientApi.reducerPath]: clientApi.reducer,
    },
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware()
        .prepend(sessionListener.middleware)
        .concat(agencyApi.middleware, clientApi.middleware),
  })
}
export const store = createAppStore()
setupListeners(store.dispatch)
export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch

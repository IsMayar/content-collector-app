import { publicOrigin, supportEmail } from './pageMetadata'

export const env = {
  production: import.meta.env.PROD,
  test: import.meta.env.MODE === 'test',
  development: import.meta.env.DEV,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1/',
  publicOrigin: publicOrigin(import.meta.env.VITE_PUBLIC_ORIGIN),
  supportEmail: supportEmail(import.meta.env.VITE_SUPPORT_EMAIL),
} as const

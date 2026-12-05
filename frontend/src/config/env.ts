export const env = {
  production: import.meta.env.PROD,
  test: import.meta.env.MODE === 'test',
  development: import.meta.env.DEV,
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1/',
} as const

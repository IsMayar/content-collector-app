import { agencyApi } from '@/services/api/baseApi'
import { clientApi } from '@/services/api/clientApi'
import { z } from 'zod'

const imageSchema = z.object({
  image: z
    .string()
    .max(2_000_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .nullable(),
})
type BrandImage = z.infer<typeof imageSchema>

export const brandImageApi = agencyApi
  .enhanceEndpoints({ addTagTypes: ['BrandImage'] })
  .injectEndpoints({
    endpoints: (build) => ({
      readBrandImage: build.query<BrandImage, string>({
        query: (path) => path,
        transformResponse: (data) => imageSchema.parse(data),
        providesTags: (_data, _error, path) => [
          { type: 'BrandImage', id: path },
        ],
      }),
      writeBrandImage: build.mutation<
        BrandImage,
        { path: string; file?: File }
      >({
        query: ({ path, file }) => ({
          url: path,
          method: file ? 'PUT' : 'DELETE',
          body: file,
          headers: file ? { 'Content-Type': file.type } : undefined,
          timeout: 65_000,
        }),
        transformResponse: (data) => imageSchema.parse(data),
        invalidatesTags: (_data, error, { path }) =>
          error
            ? []
            : [
                { type: 'BrandImage', id: path },
                ...(path === 'branding/me' ? ['BrandImage' as const] : []),
              ],
      }),
    }),
  })

export const clientBrandImageApi = clientApi.injectEndpoints({
  endpoints: (build) => ({
    previewInvitationBranding: build.mutation<
      BrandImage,
      { token: string; team: boolean }
    >({
      query: (body) => ({ url: 'branding/invitation', method: 'POST', body }),
      transformResponse: (data) => imageSchema.parse(data),
    }),
    readClientBrandImage: build.query<BrandImage, string>({
      query: (project) => `client/projects/${project}/branding`,
      keepUnusedDataFor: 0,
      transformResponse: (data) => imageSchema.parse(data),
    }),
  }),
})

export const ownPhotoPath = 'branding/me'
export const logoPath = (workspace: string) =>
  `branding/workspaces/${workspace}/logo`
export const memberPhotoPath = (workspace: string, member: string) =>
  `branding/workspaces/${workspace}/members/${member}/photo`

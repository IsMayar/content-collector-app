import { useRef, useState } from 'react'
import { BrandAvatar } from './BrandAvatar'
import { brandImageApi } from './brandImageApi'
import { errorMessage } from '@/shared/utils/apiError'

export function BrandImageEditor({
  path,
  name,
  square = false,
  disabled = false,
  showPreview = true,
}: {
  path: string
  name: string
  square?: boolean
  disabled?: boolean
  showPreview?: boolean
}) {
  const query = brandImageApi.useReadBrandImageQuery(path)
  const [write, mutation] = brandImageApi.useWriteBrandImageMutation()
  const input = useRef<HTMLInputElement>(null)
  const locked = useRef(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const image = query.currentData?.image
  const label = square ? 'Workspace logo' : 'Profile picture'
  const busy = mutation.isLoading
  const unavailable = disabled || busy || query.isLoading || query.isError

  async function change(file?: File) {
    if (locked.current || unavailable) return
    setError('')
    setMessage('')
    if (
      file &&
      (!['image/png', 'image/jpeg'].includes(file.type) ||
        file.size > 1_000_000 ||
        !file.size)
    ) {
      setError('Choose a JPG or PNG image under 1 MB.')
      return
    }
    locked.current = true
    try {
      await write({ path, file }).unwrap()
      setMessage(file ? 'Image saved.' : 'Image removed.')
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      locked.current = false
    }
  }

  return (
    <section aria-label={label} className="mt-4 border-t border-slate-200 pt-4">
      <div className="flex flex-wrap items-center gap-3">
        {showPreview && (
          <BrandAvatar
            name={name}
            image={image}
            square={square}
            className="h-14 w-14 text-lg"
          />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900">{label}</h3>
          <p className="mt-1 text-xs text-slate-500">JPG or PNG · up to 1 MB</p>
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          aria-label={`Choose ${label.toLowerCase()}`}
          className="sr-only"
          tabIndex={-1}
          disabled={unavailable}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (file) void change(file)
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            disabled={unavailable}
            onClick={() => input.current?.click()}
          >
            {busy
              ? 'Saving…'
              : image
                ? 'Replace image'
                : `Upload ${square ? 'logo' : 'photo'}`}
          </button>
          {image && (
            <button
              type="button"
              className="px-2 py-2 text-sm font-medium text-red-700 disabled:opacity-50"
              disabled={unavailable}
              onClick={() => void change()}
            >
              Remove
            </button>
          )}
        </div>
      </div>
      {disabled && (
        <p className="mt-2 text-xs text-slate-500">
          Image changes are unavailable in read-only mode.
        </p>
      )}
      {query.isError && (
        <p className="mt-2 text-sm text-slate-600">
          Could not load the image.{' '}
          <button
            type="button"
            className="text-blue-700 underline"
            onClick={() => void query.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="mt-2 text-sm text-emerald-700">
          {message}
        </p>
      )}
    </section>
  )
}

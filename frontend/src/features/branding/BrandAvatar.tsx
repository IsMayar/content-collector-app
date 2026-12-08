import { useState } from 'react'

export function avatarInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join('')
      .toUpperCase() || 'U'
  )
}

export function BrandAvatar({
  name,
  image,
  className = '',
  square = false,
}: {
  name: string
  image?: string | null
  className?: string
  square?: boolean
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const initials = avatarInitials(name)
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-blue-50 font-semibold text-blue-700 ${square ? 'rounded-lg' : 'rounded-full'} ${className}`}
    >
      {image && image !== failedImage ? (
        <img
          src={`data:image/png;base64,${image}`}
          alt=""
          className={`h-full w-full ${square ? 'object-contain' : 'object-cover'}`}
          onError={() => setFailedImage(image)}
        />
      ) : (
        initials
      )}
    </span>
  )
}

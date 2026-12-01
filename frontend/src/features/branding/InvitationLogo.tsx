import { useEffect, useState } from 'react'
import { clientBrandImageApi } from './brandImageApi'

export function InvitationLogo({
  token,
  team = false,
}: {
  token: string
  team?: boolean
}) {
  const [load] = clientBrandImageApi.usePreviewInvitationBrandingMutation()
  const [loaded, setLoaded] = useState<{
    token: string
    team: boolean
    image: string
  } | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    const request = load({ token, team })
    void request
      .unwrap()
      .then(({ image }) => {
        if (active && image) setLoaded({ token, team, image })
      })
      .catch(() => {
        /* Branding is optional; the existing invitation stays usable. */
      })
    return () => {
      active = false
      request.abort()
      request.reset()
    }
  }, [token, team, load])

  const image =
    loaded?.token === token && loaded.team === team ? loaded.image : null
  if (!image) return null
  return (
    <div className="mb-4 flex justify-center">
      <img
        src={`data:image/png;base64,${image}`}
        alt="Workspace logo"
        className="max-h-16 max-w-40 object-contain"
      />
    </div>
  )
}

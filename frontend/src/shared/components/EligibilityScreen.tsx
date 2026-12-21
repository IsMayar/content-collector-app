import { useState } from 'react'
import { Link } from 'react-router'

export function EligibilityScreen({ onEligible }: { onEligible: () => void }) {
  const [confirmed, setConfirmed] = useState(false)

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (confirmed) onEligible()
      }}
    >
      <h2 className="text-xl font-semibold">Before you continue</h2>
      <p>
        Read the <Link to="/terms">Terms of Service</Link> and{' '}
        <Link to="/privacy">Privacy Policy</Link>.
      </p>
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          required
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>
          I agree to the Terms of Service and confirm I am authorized to use
          AsanShare lawfully.
        </span>
      </label>
      <button
        className="w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-50"
        type="submit"
        disabled={!confirmed}
      >
        Continue
      </button>
    </form>
  )
}

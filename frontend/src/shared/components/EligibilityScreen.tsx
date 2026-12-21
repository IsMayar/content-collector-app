import { useState } from 'react'
import { Link } from 'react-router'

export function TermsAcceptanceCheckbox({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[13px] leading-5 text-slate-700">
      <input
        type="checkbox"
        required
        checked={checked}
        className="size-[24px]! shrink-0 cursor-pointer appearance-auto! accent-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>
        I agree to the Terms of Service and confirm I am authorized to use
        AsanShare lawfully.
      </span>
    </label>
  )
}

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
      <TermsAcceptanceCheckbox checked={confirmed} onChange={setConfirmed} />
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

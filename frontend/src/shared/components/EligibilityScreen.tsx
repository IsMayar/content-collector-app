import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

const blockedKey = 'asanshare-eligibility-blocked-v1'

function previouslyBlocked() {
  try {
    return sessionStorage.getItem(blockedKey) === '1'
  } catch {
    return false
  }
}

export function EligibilityScreen({ onEligible }: { onEligible: () => void }) {
  const [step, setStep] = useState<'age' | 'confirm' | 'blocked'>(() =>
    previouslyBlocked() ? 'blocked' : 'age',
  )
  const [age, setAge] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  function checkAge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const years = Number(age)
    if (!age || !Number.isInteger(years) || years < 0 || years > 130) return
    if (years < 13) {
      try {
        sessionStorage.setItem(blockedKey, '1')
      } catch {
        // The in-memory denial still applies if storage is unavailable.
      }
      setStep('blocked')
    } else {
      setAge('')
      setStep('confirm')
    }
  }

  const buttonClass =
    'w-full rounded-lg bg-blue-700 px-4 py-3 font-semibold text-white disabled:opacity-50'

  if (step === 'blocked')
    return (
      <section aria-label="Eligibility">
        <h2 className="text-xl font-semibold">Unable to continue</h2>
        <p role="status">You cannot continue with this service at this time.</p>
      </section>
    )

  if (step === 'confirm')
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
            I agree to the Terms of Service and confirm that I can lawfully use
            AsanShare without any additional permission or safeguard that has
            not been provided.
          </span>
        </label>
        <button className={buttonClass} type="submit" disabled={!confirmed}>
          Continue
        </button>
      </form>
    )

  return (
    <form className="space-y-4" onSubmit={checkAge}>
      <h2 className="text-xl font-semibold">Age check</h2>
      <label className="block">
        <span className="block">What is your age in years?</span>
        <input
          className="mt-2 w-full rounded-lg border border-slate-300 p-3"
          type="number"
          min="0"
          max="130"
          step="1"
          autoComplete="off"
          required
          value={age}
          onChange={(event) => setAge(event.target.value)}
        />
      </label>
      <button className={buttonClass} type="submit" disabled={!age}>
        Continue
      </button>
    </form>
  )
}

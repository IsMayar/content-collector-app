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
  const [minor, setMinor] = useState(false)

  function checkAge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const years = Number(age)
    if (!age || !Number.isInteger(years) || years < 0 || years > 130) return
    setAge('')
    if (years < 13) {
      try {
        sessionStorage.setItem(blockedKey, '1')
      } catch {
        // The in-memory denial still applies if storage is unavailable.
      }
      setStep('blocked')
    } else {
      setMinor(years < 18)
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
        <p>
          A parent or guardian can contact{' '}
          <a href="mailto:contact@ayaantrix.com">contact@ayaantrix.com</a> with
          privacy questions.
        </p>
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
        {minor && (
          <section
            aria-label="Privacy and safety"
            className="space-y-2 text-sm"
          >
            <h3 className="font-semibold">Keep your information safe</h3>
            <p>
              Only share what your project needs. Do not share your home
              address, identity documents, passwords or private photos.
            </p>
            <p>
              If you need permission from a parent or guardian, or you are not
              sure you can use this service, stop here. AsanShare cannot verify
              parent or guardian permission at this time.
            </p>
            <p>
              You or your parent or guardian can ask about your data or request
              its deletion at{' '}
              <a href="mailto:contact@ayaantrix.com">contact@ayaantrix.com</a>.
            </p>
          </section>
        )}
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
          <span>
            {minor
              ? 'I agree to the Terms of Service and can use AsanShare lawfully. I do not need permission or extra protection that has not been provided.'
              : 'I agree to the Terms of Service and confirm that I can lawfully use AsanShare without any additional permission or safeguard that has not been provided.'}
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

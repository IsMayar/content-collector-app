import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EligibilityScreen } from '@/shared/components/EligibilityScreen'

afterEach(() => sessionStorage.clear())

function setup() {
  const onEligible = vi.fn()
  render(
    <MemoryRouter>
      <EligibilityScreen onEligible={onEligible} />
    </MemoryRouter>,
  )
  return onEligible
}

describe('terms acceptance', () => {
  it('shows the terms and privacy links without asking for age', () => {
    const onEligible = setup()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.queryByText(/age check/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      '/terms',
    )
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/privacy',
    )
    expect(onEligible).not.toHaveBeenCalled()
  })

  it('requires affirmative terms confirmation before continuing', () => {
    const onEligible = setup()
    const button = screen.getByRole('button', { name: 'Continue' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onEligible).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('checkbox'))
    expect(button).toBeEnabled()
    fireEvent.click(button)
    expect(onEligible).toHaveBeenCalledOnce()
    expect(sessionStorage.length).toBe(0)
  })

  it('does not use an obsolete age-screen denial marker', () => {
    sessionStorage.setItem('asanshare-eligibility-blocked-v1', '1')
    const onEligible = setup()
    expect(screen.getByRole('checkbox')).toBeVisible()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(onEligible).not.toHaveBeenCalled()
  })
})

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

describe('launch eligibility', () => {
  it('denies under-13 selection without collecting contact details', () => {
    const onEligible = setup()
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '12' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(onEligible).not.toHaveBeenCalled()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(sessionStorage.getItem('asanshare-eligibility-blocked-v1')).toBe('1')
  })

  it('requires lawful-use confirmation after a teen enters their age', () => {
    const onEligible = setup()
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    const safety = screen.getByRole('region', { name: 'Privacy and safety' })
    expect(safety).toBeVisible()
    expect(screen.getByText(/cannot verify/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(onEligible).toHaveBeenCalledOnce()
    expect(sessionStorage.length).toBe(0)
  })

  it('does not show the minor-specific notice to an adult', () => {
    const onEligible = setup()
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '18' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    const safety = screen.queryByRole('region', { name: 'Privacy and safety' })
    expect(safety).toBeNull()
    expect(onEligible).not.toHaveBeenCalled()
  })

  it('preserves denial after returning to the eligibility screen', () => {
    sessionStorage.setItem('asanshare-eligibility-blocked-v1', '1')
    const onEligible = setup()
    expect(screen.getByRole('status')).toBeVisible()
    expect(screen.queryByRole('spinbutton')).toBeNull()
    expect(onEligible).not.toHaveBeenCalled()
  })
})

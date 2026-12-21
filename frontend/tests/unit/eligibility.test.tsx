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
  })

  it('requires lawful-use confirmation after a teen enters their age', () => {
    const onEligible = setup()
    fireEvent.change(screen.getByRole('spinbutton'), {
      target: { value: '15' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(onEligible).toHaveBeenCalledOnce()
  })
})

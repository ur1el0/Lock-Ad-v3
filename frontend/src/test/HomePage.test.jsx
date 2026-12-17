import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HomePage } from '../pages/HomePage'

const mockUseAuth = vi.fn()
const mockUseRoute = vi.fn()

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('../context/useRoute', () => ({
  useRoute: () => mockUseRoute(),
}))

vi.mock('../components/Map', () => ({
  Map: () => <div data-testid="mock-map">Map</div>,
}))

describe('HomePage header and role display', () => {
  beforeEach(() => {
    mockUseRoute.mockReturnValue({
      originLat: '13.9381',
      originLng: '121.6238',
      destLat: '13.9442',
      destLng: '121.6179',
      routeGeometry: null,
      isTracking: false,
      setDestLat: vi.fn(),
      setDestLng: vi.fn(),
    })
  })

  it('displays Moderator for staff users', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 1, username: 'mod', is_staff: true },
      logout: vi.fn(),
    })

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Moderator')).toBeInTheDocument()
    expect(screen.getByRole('banner').className).toContain('z-30')
  })

  it('displays Resident for non-staff users', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 2, username: 'citizen', is_staff: false },
      logout: vi.fn(),
    })

    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Resident')).toBeInTheDocument()
  })
})

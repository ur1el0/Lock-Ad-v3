import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  addEmergencyContact,
  deleteEmergencyContact,
  getEmergencyContacts,
} from '../api/emergency'
import { useAuth } from '../hooks/useAuth'
import { EmergencyContactsPage } from '../pages/EmergencyContactsPage'

vi.mock('../api/emergency', () => ({
  addEmergencyContact: vi.fn(),
  deleteEmergencyContact: vi.fn(),
  getEmergencyContacts: vi.fn(),
}))

vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(),
}))

describe('emergency contacts page', () => {
  beforeEach(() => {
    getEmergencyContacts.mockResolvedValue([{
      id: 1,
      name: 'Mina Reyes',
      phone_number: '+639171234567',
      relationship: 'Sibling',
    }])
    useAuth.mockReturnValue({ user: { is_staff: false } })
  })

  it('renders contacts returned as a flat list by the API helper', async () => {
    render(<EmergencyContactsPage />)

    expect(await screen.findByText('Mina Reyes')).toBeInTheDocument()
    expect(screen.getByText('+639171234567 • Sibling')).toBeInTheDocument()
    expect(addEmergencyContact).not.toHaveBeenCalled()
    expect(deleteEmergencyContact).not.toHaveBeenCalled()
  })

  it('uses an accessible confirmation dialog for staff contact deletion', async () => {
    useAuth.mockReturnValue({ user: { is_staff: true } })
    deleteEmergencyContact.mockResolvedValue(null)
    const user = userEvent.setup()

    render(<EmergencyContactsPage />)

    await screen.findByText('Mina Reyes')
    await user.click(
      screen.getByRole('button', { name: 'Delete Mina Reyes from emergency contacts' }),
    )
    expect(screen.getByText('Remove emergency contact?')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remove contact' }))
    await waitFor(() => {
      expect(deleteEmergencyContact).toHaveBeenCalledWith(1)
    })
  })
})

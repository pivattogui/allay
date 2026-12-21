import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ChangePasswordDialog } from './ChangePasswordDialog'

const changePassword = vi.fn()
const toastError = vi.fn()
const toastSuccess = vi.fn()

vi.mock('@/lib/api', () => ({ changePassword: (...args: unknown[]) => changePassword(...args) }))
vi.mock('sonner', () => ({ toast: { error: (m: string) => toastError(m), success: (m: string) => toastSuccess(m) } }))

function fill(current: string, next: string, confirmation: string) {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } })
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: next } })
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirmation } })
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
}

describe('ChangePasswordDialog', () => {
  beforeEach(() => {
    changePassword.mockReset().mockResolvedValue(undefined)
    toastError.mockReset()
    toastSuccess.mockReset()
  })

  it('rejects a confirmation that does not match', () => {
    render(<ChangePasswordDialog open onOpenChange={vi.fn()} />)
    fill('old-password', 'new-password-1', 'new-password-2')

    expect(toastError).toHaveBeenCalledWith('The new passwords do not match')
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('submits and closes on success', async () => {
    const onOpenChange = vi.fn()
    render(<ChangePasswordDialog open onOpenChange={onOpenChange} />)
    fill('old-password', 'new-password-1', 'new-password-1')

    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(changePassword).toHaveBeenCalledWith('old-password', 'new-password-1')
    expect(toastSuccess).toHaveBeenCalled()
  })

  it('shows the server error and stays open', async () => {
    changePassword.mockRejectedValue(new Error('Current password is incorrect'))
    const onOpenChange = vi.fn()
    render(<ChangePasswordDialog open onOpenChange={onOpenChange} />)
    fill('wrong', 'new-password-1', 'new-password-1')

    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith('Current password is incorrect'))
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RawPropertiesSection } from './RawPropertiesSection'

const mutateAsync = vi.fn()
const toast = vi.fn()
let savedContent: string | null = '# comment\nmotd=hi\n'

vi.mock('@/hooks/useServerProperties', () => ({
  useRawServerProperties: () => ({ data: savedContent, isLoading: false, error: null }),
  useUpdateRawServerProperties: () => ({ mutateAsync, isPending: false }),
}))

vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast }),
}))

describe('RawPropertiesSection', () => {
  beforeEach(() => {
    savedContent = '# comment\nmotd=hi\n'
    mutateAsync.mockReset().mockResolvedValue({ needsRestart: true, portConflict: false })
    toast.mockReset()
  })

  it('shows the file with its comments and saves edits verbatim', async () => {
    render(<RawPropertiesSection serverId="server-1" />)

    const editor = screen.getByLabelText('server.properties') as HTMLTextAreaElement
    expect(editor.value).toBe('# comment\nmotd=hi\n')

    fireEvent.change(editor, { target: { value: '# comment\nmotd=hello\n' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalledWith('# comment\nmotd=hello\n'))
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Restart the server to apply the changes' }),
    )
  })

  it('reports a port conflict as an error', async () => {
    mutateAsync.mockResolvedValue({ needsRestart: false, portConflict: true })
    render(<RawPropertiesSection serverId="server-1" />)

    fireEvent.change(screen.getByLabelText('server.properties'), { target: { value: 'server-port=1\n' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' })))
  })

  it('explains that a missing file is created on the first start', () => {
    savedContent = null
    render(<RawPropertiesSection serverId="server-1" />)

    expect(screen.getByPlaceholderText('The file is created on the first start.')).toBeDefined()
  })
})

import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ImportDropZone } from './ImportDropZone'

const archive = (name: string) => new File(['x'], name)

function renderDropZone() {
  const onFileSelected = vi.fn()
  const { container } = render(<ImportDropZone onFileSelected={onFileSelected} uploadProgress={null} />)
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  return { onFileSelected, input }
}

describe('ImportDropZone', () => {
  it('offers .gz to the picker, since macOS matches only the last extension of .tar.gz', () => {
    const { input } = renderDropZone()

    expect(input.accept.split(',')).toEqual(expect.arrayContaining(['.zip', '.tgz', '.gz']))
  })

  it.each(['backupAllayServer.tar.gz', 'world.TGZ', 'export.zip'])('accepts %s', (name) => {
    const { input, onFileSelected } = renderDropZone()

    fireEvent.change(input, { target: { files: [archive(name)] } })

    expect(onFileSelected).toHaveBeenCalledWith(expect.objectContaining({ name }))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('rejects a plain .gz with a visible reason', () => {
    const { input, onFileSelected } = renderDropZone()

    fireEvent.change(input, { target: { files: [archive('latest.log.gz')] } })

    expect(onFileSelected).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('latest.log.gz is not a .zip, .tar.gz or .tgz archive')
  })
})

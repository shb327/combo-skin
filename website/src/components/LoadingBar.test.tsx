import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { forwardShare } from './forwardShare'
import { LoadingBar } from './LoadingBar'

describe('forwardShare', () => {
  it('stays unknown until a file has finished', () => {
    expect(forwardShare(null, 0, 0)).toBeNull()
    expect(forwardShare(null, 0, 12)).toBeNull()
  })

  it('gives the share, rounded, and only moves forward', () => {
    expect(forwardShare(null, 3, 4)).toBe(75)
    expect(forwardShare(75, 3, 10)).toBe(75)
    expect(forwardShare(75, 9, 10)).toBe(90)
  })

  it('stops at 95 until the view is drawn', () => {
    expect(forwardShare(90, 10, 10)).toBe(95)
    expect(forwardShare(null, 12, 10)).toBe(95)
  })

  it('keeps what it had for an event without a total', () => {
    expect(forwardShare(40, 0, 0)).toBe(40)
  })

  it('starts a new load from nothing', () => {
    expect(forwardShare(null, 1, 4)).toBe(25)
  })
})

const bar = () => screen.getByRole('progressbar', { name: '3D view download' })

describe('LoadingBar', () => {
  it('is indeterminate before any file has finished, with its caption under it', () => {
    const { rerender } = render(<LoadingBar loaded={0} total={0} text="Loading 3D view…" />)
    expect(bar()).not.toHaveAttribute('aria-valuenow')
    expect(bar().querySelector('[data-indeterminate]')).toBeInTheDocument()
    expect(screen.getByText('Loading 3D view…')).toBeInTheDocument()
    rerender(<LoadingBar loaded={0} total={8} text="Loading 3D view…" />)
    expect(bar()).not.toHaveAttribute('aria-valuenow')
  })

  it('shows the share forward only, moving by transform alone', () => {
    const { rerender } = render(<LoadingBar loaded={3} total={4} text="Loading 3D view…" />)
    expect(bar()).toHaveAttribute('aria-valuenow', '75')
    const fill = bar().querySelector('[data-fill]') as HTMLElement
    expect(fill.style.transform).toBe('scaleX(0.75)')
    expect(fill).toHaveClass('transition-transform')
    expect(bar().querySelector('[data-indeterminate]')).toBeNull()
    rerender(<LoadingBar loaded={3} total={10} text="Loading 3D view…" />)
    expect(bar()).toHaveAttribute('aria-valuenow', '75')
    rerender(<LoadingBar loaded={9} total={10} text="Loading 3D view…" />)
    expect(bar()).toHaveAttribute('aria-valuenow', '90')
    rerender(<LoadingBar loaded={10} total={10} text="Loading 3D view…" />)
    expect(bar()).toHaveAttribute('aria-valuenow', '95')
  })

  it('is no progressbar once done', () => {
    render(<LoadingBar loaded={3} total={4} text="Loading 3D view…" done />)
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})

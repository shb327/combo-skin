import { useState, useRef, useCallback, useEffect, useMemo, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { FiSearch } from 'react-icons/fi'
import { getAllKnives } from '@/data/knives'
import { getAllGloves } from '@/data/gloves'
import { finishCount } from '@/api/counts'
import { useComboCounts } from '@/api/queries'
import { comboCount } from '@/components/comboText'
import { matcher } from '@/components/match'
import { count } from '@/usage/count'

interface SearchItem {
  id: string
  fullName: string
  type: 'knife' | 'glove'
  typeId: string
  finishId: string
}

export function Search() {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  // The phone's overlay and the desktop's dropdown each have a field; one of the two is hidden.
  const phoneInput = useRef<HTMLInputElement>(null)
  const desktopInput = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const phoneResults = useRef<HTMLDivElement>(null)
  // Whether something was typed since the search was opened: closing it then counts one search.
  const typed = useRef(false)
  const navigate = useNavigate()

  const allItems = useMemo<SearchItem[]>(() => {
    const knives = getAllKnives().map((k) => ({
      id: k.id,
      fullName: k.fullName,
      type: 'knife' as const,
      typeId: k.typeId,
      finishId: k.finishId,
    }))
    const gloves = getAllGloves().map((g) => ({
      id: g.id,
      fullName: g.fullName,
      type: 'glove' as const,
      typeId: g.typeId,
      finishId: g.finishId,
    }))
    return [...knives, ...gloves]
  }, [])

  const filteredItems = useMemo(() => {
    if (!query.trim()) {
      return allItems.slice(0, 6)
    }
    const matches = matcher(query)
    return allItems.filter((item) => matches(item.fullName)).slice(0, 6)
  }, [query, allItems])

  // Focused in the tap itself: iOS opens the keyboard only then. It would also scroll the page.
  const open = (input: RefObject<HTMLInputElement | null>) => {
    flushSync(() => setIsOpen(true))
    input.current?.focus({ preventScroll: true })
  }

  const type = (text: string) => {
    typed.current = text.trim() !== ''
    setQuery(text)
  }

  const close = useCallback(() => {
    setIsOpen(false)
    if (typed.current) count('search')
    typed.current = false
  }, [])

  // On a phone the page behind the overlay doesn't scroll (index.css).
  useEffect(() => {
    if (!isOpen) return
    const root = document.documentElement
    root.classList.add('search-open')
    return () => root.classList.remove('search-open')
  }, [isOpen])

  // With its keyboard up, iOS moves the whole page under a swipe, the overlay with it, whatever
  // the page's overflow: the overlay's contents take the height left above the keyboard, and a
  // swipe does nothing but scroll them.
  useEffect(() => {
    const contents = phoneResults.current
    const viewport = window.visualViewport
    if (!isOpen || !contents || !viewport) return
    let startY = 0
    const fit = () => {
      contents.style.height = `${viewport.height}px`
    }
    const start = (event: TouchEvent) => {
      startY = event.touches[0].clientY
    }
    const hold = (event: TouchEvent) => {
      const down = event.touches[0].clientY > startY
      const { scrollTop, clientHeight, scrollHeight } = contents
      // At the end it would pass, it would move the page instead.
      if (down ? scrollTop <= 0 : scrollTop + clientHeight >= scrollHeight - 1) event.preventDefault()
    }
    fit()
    viewport.addEventListener('resize', fit)
    contents.addEventListener('touchstart', start, { passive: true })
    contents.addEventListener('touchmove', hold, { passive: false })
    return () => {
      viewport.removeEventListener('resize', fit)
      contents.removeEventListener('touchstart', start)
      contents.removeEventListener('touchmove', hold)
    }
  }, [isOpen])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        close()
      }
    }

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        close()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [close])

  const handleItemClick = (item: SearchItem) => {
    close()
    setQuery('')
    if (item.type === 'knife') {
      navigate(`/knives/${item.typeId}/${item.finishId}/combos`)
    } else {
      navigate(`/gloves/${item.typeId}/${item.finishId}/combos`)
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {!isOpen ? (
        <>
          {/* Mobile: icon only, 44 px to tap, its right edge in line with the content's */}
          <button
            aria-label="Search"
            onClick={() => open(phoneInput)}
            className="md:hidden flex items-center justify-center size-11 -my-0.5 -mr-3.5 text-white/70 hover:text-white focus-visible:text-white transition-colors"
          >
            <FiSearch className="w-5 h-5" />
          </button>
          {/* Desktop: pill button */}
          <button
            onClick={() => open(desktopInput)}
            className="hidden md:flex items-center gap-3 px-6 py-2.5 w-72 text-sm text-white/50 bg-[#27272a] rounded-full hover:bg-[#323236] hover:text-white/70 focus-visible:bg-[#323236] focus-visible:text-white/70 transition-colors"
          >
            <FiSearch className="w-4 h-4" />
            <span>Search</span>
          </button>
        </>
      ) : (
        <>
          {/* Mobile: full-screen overlay */}
          <div className="md:hidden fixed inset-0 z-50 bg-[#0A0A0C]">
            <div ref={phoneResults} className="h-full overflow-y-auto overscroll-contain p-4">
              <div className="flex items-center gap-3 px-4 py-3 bg-[#27272a] rounded-full">
                <FiSearch className="w-5 h-5 text-white/50" />
                <input
                  ref={phoneInput}
                  type="text"
                  value={query}
                  onChange={(e) => type(e.target.value)}
                  placeholder="Search knives & gloves..."
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className="flex-1 bg-transparent text-base text-white placeholder-white/50 outline-none"
                />
                <button
                  onClick={() => {
                    close()
                    setQuery('')
                  }}
                  className="text-white/50 hover:text-white focus-visible:text-white text-sm"
                >
                  Cancel
                </button>
              </div>

              <div className="mt-4">
                {filteredItems.length > 0 ? (
                  <ul className="bg-[#27272a] rounded-2xl overflow-hidden">
                    {filteredItems.map((item) => (
                      <li key={item.id}>
                        <button
                          onClick={() => handleItemClick(item)}
                          className="w-full px-4 py-3.5 text-left text-base text-white/80 hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white transition-colors border-b border-white/5 last:border-0"
                        >
                          {item.fullName}
                          <ResultCount item={item} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : query.trim() ? (
                  <div className="px-4 py-3 text-base text-white/50">No results found</div>
                ) : null}
              </div>
            </div>
          </div>

          {/* Desktop: dropdown */}
          <div className="hidden md:block w-72">
            <div className="flex items-center gap-3 px-6 py-2.5 bg-[#27272a] rounded-full">
              <FiSearch className="w-4 h-4 text-white/50" />
              <input
                ref={desktopInput}
                type="text"
                value={query}
                onChange={(e) => type(e.target.value)}
                placeholder="Search knives & gloves..."
                className="flex-1 bg-transparent text-base roomy:text-sm text-white placeholder-white/50 outline-none"
              />
            </div>

            <div className="absolute top-full left-0 right-0 mt-2 bg-[#27272a] rounded-2xl shadow-xl overflow-hidden">
              {filteredItems.length > 0 ? (
                <ul className="py-2">
                  {filteredItems.map((item) => (
                    <li key={item.id}>
                      <button
                        onClick={() => handleItemClick(item)}
                        className="w-full px-4 py-2.5 text-left text-sm text-white/80 hover:bg-white/5 hover:text-white focus-visible:bg-white/5 focus-visible:text-white transition-colors"
                      >
                        {item.fullName}
                        <ResultCount item={item} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-3 text-sm text-white/50">No results found</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/** A result's published combos after its name, in the finish cards' wording; nothing while
 * counts load, after a failure, or for none. Rendered only while the search is open, so the
 * counts are asked for once it is opened, not on every page, and a page that leaves the counts
 * still cancels their request. */
function ResultCount({ item }: { item: SearchItem }) {
  const counts = useComboCounts()
  if (!counts) return null
  const count = finishCount(counts, item.type === 'knife' ? 'knives' : 'gloves', item.typeId, item.finishId)
  if (count === 0) return null
  // The space keeps the name and the count apart for screen readers too.
  return (
    <>
      {' '}
      <span className="ml-1 text-white/40 whitespace-nowrap">{comboCount(count)}</span>
    </>
  )
}

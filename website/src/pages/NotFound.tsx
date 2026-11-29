import { Link } from 'react-router-dom'
import { useDocumentTitle } from '@/meta/useDocumentTitle'

const LINKS = [
  ['/', 'Home'],
  ['/gloves', 'Gloves'],
  ['/knives', 'Knives'],
] as const

/** Any path the site has no page for; `404.html` is this page, prerendered. */
export function NotFound() {
  useDocumentTitle({ page: 'not-found' })
  return (
    <div className="px-4 md:px-16 lg:px-44 pt-4 md:pt-8 pb-8 md:pb-16">
      <h1 className="text-2xl md:text-3xl font-semibold text-white mb-1 md:mb-2">Page not found</h1>
      <p className="text-sm md:text-base text-white/60 mb-4 md:mb-8">There is no page at this address.</p>
      <ul className="flex flex-wrap gap-3">
        {LINKS.map(([to, text]) => (
          <li key={to}>
            <Link
              to={to}
              className="inline-block px-4 py-2 rounded-lg bg-white/10 text-white text-sm md:text-base hover:bg-white/20 focus-visible:bg-white/20 transition-colors"
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A type or finish the bundled catalog doesn't know: its message, titled as not found. */
export function Unknown({ text }: { text: string }) {
  useDocumentTitle({ page: 'not-found' })
  return (
    <div className="px-4 md:px-16 lg:px-44 pt-4 md:pt-8 pb-8 md:pb-16">
      <p className="text-white">{text}</p>
    </div>
  )
}

import { useEffect, useRef } from 'react'
import { Link, useParams, useLocation } from 'react-router-dom'
import { ApiError, type Kind, type PublicCombo } from '@/api/client'
import { useFinishCombos } from '@/api/queries'
import { BackLink } from '@/components/BackLink'
import { ComboPictures } from '@/components/ComboPictures'
import { comboAlt, comboConditions, comboSummary, itemName } from '@/components/comboText'
import { Message } from '@/components/Message'
import { scoreColor } from '@/components/score'
import { getAllGloves } from '@/data/gloves'
import { getAllKnives } from '@/data/knives'
import { ViewerHost } from '@/viewer/ViewerHost'
import { copyUrl, pictureUrl } from '@/api/images'
import { CatalogImage } from '@/components/CatalogImage'
import { trailOf } from '@/meta/trail'
import { useDocumentTitle } from '@/meta/useDocumentTitle'
import { Unknown } from '@/pages/NotFound'
import { count } from '@/usage/count'
import { useComboViews, useItemView } from '@/usage/useViews'

type CatalogItem = ReturnType<typeof getAllGloves>[number]

/** The line under the heading's size, shared by its empty stand-in while the combos load. */
const SUMMARY_LINE = 'text-xs md:text-sm mt-1'

export function Combos() {
  const { itemId, finishId } = useParams<{ itemId: string; finishId: string }>()
  const location = useLocation()
  const isGlove = location.pathname.startsWith('/gloves')

  const allItems = isGlove ? getAllGloves() : getAllKnives()
  const item = allItems.find((i) => i.typeId === itemId && i.finishId === finishId)

  if (!item) {
    return <Unknown text="Item not found" />
  }

  return <FinishCombos key={item.id} kind={isGlove ? 'gloves' : 'knives'} item={item} />
}

/** A page opened at `#<combo id>` (the playground's "In the library") scrolls that card into
 * view once the combos have loaded, after `ScrollToTop` has put the page at its top. */
function useScrollToCard(combos: PublicCombo[] | undefined) {
  const { hash } = useLocation()
  const done = useRef<string | null>(null)
  useEffect(() => {
    const id = hash.slice(1)
    if (!combos || !id || done.current === id || !combos.some((combo) => combo.id === id)) return
    done.current = id
    document.getElementById(id)?.scrollIntoView({ block: 'start' })
  }, [combos, hash])
}

/** The combos of a finish the bundled catalog knows; its slugs, not the URL's, go to the API. */
function FinishCombos({ kind, item }: { kind: Kind; item: CatalogItem }) {
  const query = useFinishCombos(kind, item.typeId, item.finishId)
  const loading = query.isPending || (query.isError && query.isFetching)
  // Query keeps the last combos when a later refresh fails; an error shows no count and no cards.
  const combos = loading || query.isError ? undefined : query.data
  useDocumentTitle({ page: 'combos', kind, name: item.fullName, count: combos?.length })
  useScrollToCard(combos)
  const grid = useRef<HTMLDivElement>(null)
  useItemView(`${kind === 'gloves' ? 'glove' : 'knife'}/${item.typeId}/${item.finishId}`)
  useComboViews(grid, combos)

  return (
    <ViewerHost combos={combos} onLoaded={({ comboId }) => count('view_3d', comboId)}>
      {/* While the combos load, the page is at least a screen tall, so the footer starts below the
          screen and doesn't jump when the cards arrive. */}
      <div className={`px-4 md:px-16 lg:px-44 pt-4 md:pt-8 pb-8 md:pb-16${loading ? ' min-h-svh' : ''}`}>
        {/* The panel has no line spacing of its own above it, so the link keeps a little more room. */}
        <BackLink
          trail={trailOf(kind, { id: item.typeId, name: item.typeName }, { id: item.finishId, name: item.finishName })}
          gap="mb-3 md:mb-4"
        />
        <div className="bg-white/5 rounded-lg p-3 md:p-4 flex items-center gap-3 md:gap-6">
          <CatalogImage
            key={item.id}
            src={copyUrl(item.imageKey)}
            fallback={pictureUrl(item.image)}
            alt={item.fullName}
            className="h-16 w-16 md:h-24 md:w-24 object-contain"
            draggable={false}
          />
          <div className="flex-1 min-w-0">
            <h1 className="text-lg md:text-2xl font-semibold text-white md:truncate">{item.fullName}</h1>
            {combos ? (
              <p className={`text-white/60 ${SUMMARY_LINE}`}>{comboSummary(kind, item.fullName, combos.length)}</p>
            ) : (
              loading && (
                // The line's room, kept empty while the combos load, so the heading doesn't move; a
                // ten-combo line wraps like the real one.
                <p aria-hidden="true" className={`invisible ${SUMMARY_LINE}`}>
                  {comboSummary(kind, item.fullName, 10)}
                </p>
              )
            )}
          </div>
        </div>

        {loading ? (
          <Message text="Loading combos…" />
        ) : query.isError ? (
          query.error instanceof ApiError && query.error.reason === 'not_found' ? (
            <Message text="This finish was not found." />
          ) : (
            <Message text="Combos could not be loaded.">
              <button
                type="button"
                onClick={() => query.refetch()}
                className="mt-4 px-4 py-2 rounded-lg bg-white/10 text-white text-sm md:text-base hover:bg-white/20 focus-visible:bg-white/20 transition-colors cursor-pointer"
              >
                Try again
              </button>
            </Message>
          )
        ) : (
          combos &&
          combos.length > 0 && (
            <div ref={grid} className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-6 mt-4 md:mt-8">
              {combos.map((combo, index) => (
                <ComboCard key={combo.id} combo={combo} isGlove={kind === 'gloves'} first={index === 0} />
              ))}
            </div>
          )
        )}
      </div>
    </ViewerHost>
  )
}

function ScoreCircle({ score }: { score: number }) {
  const color = scoreColor(score)
  const percentage = (score / 10) * 100
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (percentage / 100) * circumference

  return (
    <div className="relative w-16 h-16 md:w-24 md:h-24 flex-shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          className="text-white/10"
        />
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{ transition: 'stroke-dashoffset 0.5s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-white/60 text-[10px] md:text-xs">Score:</span>
        <span className="text-white font-bold text-sm md:text-lg" style={{ color }}>{score}</span>
      </div>
    </div>
  )
}

/** The paired finish's combos page, or null for a finish the bundled catalog does not know. */
function pairedPage(isGlove: boolean, other: PublicCombo['glove']): string | null {
  const items = isGlove ? getAllKnives() : getAllGloves()
  const known = items.some((one) => one.typeId === other.type_slug && one.finishId === other.finish_slug)
  return known ? `/${isGlove ? 'knives' : 'gloves'}/${other.type_slug}/${other.finish_slug}/combos` : null
}

// Focus shows as the hover's look, as on every link of the site (index.css).
const PAIRED_LINK = 'hover:text-accent focus-visible:text-accent transition-colors'

/** A combo card. The first one's screenshot, the largest thing on the page, loads at once. Its
 * heading links to the paired finish's own combos page. */
function ComboCard({ combo, isGlove, first }: { combo: PublicCombo; isGlove: boolean; first: boolean }) {
  const own = isGlove ? combo.glove : combo.knife
  const other = isGlove ? combo.knife : combo.glove
  const conditions = comboConditions(combo)
  const to = pairedPage(isGlove, other)

  return (
    <article id={combo.id} className="group bg-white/5 rounded-lg overflow-hidden">
      <ComboPictures combo={combo} alt={comboAlt(own, other)} priority={first} />
      <div className="p-3 md:p-4">
        <div className="flex items-start justify-between gap-3 md:gap-4">
          <div className="flex-1 min-w-0">
            <h3 className="text-base md:text-lg font-semibold text-white">
              {to ? (
                <Link to={to} className={PAIRED_LINK}>
                  {itemName(other)}
                </Link>
              ) : (
                itemName(other)
              )}
            </h3>
            {combo.description && (
              <p className="text-white/60 text-sm md:text-base mt-1 md:mt-2 whitespace-pre-line">
                {combo.description}
              </p>
            )}
          </div>
          <ScoreCircle score={combo.rating} />
        </div>

        <div className="mt-3 md:mt-4 pt-3 md:pt-4 border-t border-white/10 grid grid-cols-2 gap-1 md:gap-2 text-xs md:text-sm">
          {conditions.map(([label, value]) => (
            <div key={label}>
              <span className="text-white/40">{label}:</span>{' '}
              <span className="text-white/80">{value}</span>
            </div>
          ))}
        </div>
      </div>
    </article>
  )
}

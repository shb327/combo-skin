/** The combo playground: the 3D view on a pair the visitor changes, one glove or knife at a time,
 * always starting on Sport Gloves | Hedge Maze with Karambit | Vanilla. Drawn inside the home
 * section's own box (the window's shell, `inline`), loaded with the window's code on the home
 * page's "Try it in 3D", with the viewer's item indexes.
 *
 * A pair is looked up in the library first (`library.ts`): a combo is drawn with its card's
 * float and seed and links to its card, with no rating (the pair alone does not earn it); any
 * other pair is drawn with each finish's lowest float and no seed. A new pair loads in the same
 * iframe over the last frame; after a failure, the next choice starts a new attempt. */
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { copyUrl, pictureUrl } from '@/api/images'
import { useApi } from '@/api/useApi'
import { CatalogImage } from '@/components/CatalogImage'
import { ComboImage } from '@/components/ComboImage'
import { TeaserImage } from '@/components/TeaserImage'
import { findInLibrary } from './library'
import { useCloseViewer } from './open'
import { PLAYGROUND, START, lookUp, pairKey, pairName, type Pair, type Pick } from './pair'
import { viewerCombo } from './params'
import { Chooser, Picker, type Side } from './Picker'
import { useViewerState } from './state'
import { comboFinishes, type Picture, type ViewTarget } from './target'
import { pairViewerCombo } from './viewerItems'
import { Standby, WindowBody, WindowShell, type BodyHandle, type ShellProps } from './ViewerWindow'

const CANNOT_DRAW = "This pair couldn't be drawn."

interface PairTarget extends ViewTarget {
  pair: Pair
  /** Its card, for a combo in the library. */
  href: string | null
}

const touchFirst = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches

const samePair = (a: Pair, b: Pair) => pairKey(a) === pairKey(b)

/** A pick's catalog picture: our copy, then the game's. */
function pickPicture(kind: 'gloves' | 'knives', pick: Pick): Picture {
  const finish = lookUp(kind, pick)?.finish
  return { src: copyUrl(finish?.image_key), fallback: pictureUrl(finish?.image) }
}

const pairFinishes = (pair: Pair): ViewTarget['finishes'] => ({
  gloves: pickPicture('gloves', pair.gloves),
  knife: pickPicture('knives', pair.knife),
})

/** The two finish pictures side by side: a pair outside the library has no screenshot. */
function PairPictures({ pair }: { pair: Pair }) {
  const { gloves, knife } = pairFinishes(pair)
  return (
    <div className="w-full h-full grid grid-cols-2">
      {([['gloves', gloves], ['knives', knife]] as const).map(([kind, { src, fallback }]) => {
        return src || fallback ? (
          <CatalogImage
            key={kind}
            src={src}
            fallback={fallback}
            alt=""
            className="w-full h-full object-contain p-4 select-none"
            draggable={false}
          />
        ) : (
          <div key={kind} />
        )
      })}
    </div>
  )
}

// At the section's width, whatever the window asks: the file the section already loaded.
const teaser = (alt: string) => <TeaserImage alt={alt} className="w-full h-full object-cover select-none" />

function PlaygroundBody({
  target,
  bodyRef,
  overlay,
  chooser,
  onDrawn,
  covered,
  ...shell
}: ShellProps & {
  target: PairTarget | null
  bodyRef: RefObject<BodyHandle | null>
  overlay: ReactNode
  chooser(enabled: boolean): ReactNode
  onDrawn(target: ViewTarget): void
  covered: boolean
}) {
  if (!target) return <Standby picture={teaser(pairName(START))} inline={shell.inline} />
  return (
    <WindowBody
      ref={bodyRef}
      {...shell}
      target={target}
      overlay={overlay}
      chooser={chooser}
      onDrawn={onDrawn}
      covered={covered}
      cannotDrawText={CANNOT_DRAW}
    />
  )
}

export default function PlaygroundWindow() {
  const onClose = useCloseViewer()
  const [state, dispatch] = useViewerState()
  const api = useApi()
  const queryClient = useQueryClient()
  // The pair asked for, its target once looked up, and the one the view shows.
  const [pair, setPair] = useState<Pair>(START)
  const [target, setTarget] = useState<PairTarget | null>(null)
  const [drawn, setDrawn] = useState<PairTarget | null>(null)
  const [looking, setLooking] = useState(false)
  const [picker, setPicker] = useState<Side | null>(null)
  const [focusSearch] = useState(() => !touchFirst())
  const body = useRef<BodyHandle>(null)
  const active = state.active?.comboId === PLAYGROUND ? state.active : null
  const phase = active?.phase ?? null
  const latest = useRef({ phase })
  useEffect(() => {
    latest.current = { phase }
  })

  const resolve = useCallback(
    async (next: Pair): Promise<PairTarget> => {
      const found = await findInLibrary(queryClient, api, next)
      const start = samePair(next, START)
      const base = { key: pairKey(next), name: pairName(next), pair: next }
      if (found) {
        const combo = found.combo
        return {
          ...base,
          rating: combo.rating,
          fields: viewerCombo(combo),
          finishes: comboFinishes(combo),
          href: found.href,
          picture: start ? teaser : (alt, sizes) => <ComboImage combo={combo} alt={alt} sizes={sizes} />,
        }
      }
      return {
        ...base,
        rating: null,
        // The catalog and the items are checked to list the same finishes.
        fields: pairViewerCombo(next)!,
        finishes: pairFinishes(next),
        href: null,
        picture: start ? teaser : () => <PairPictures pair={next} />,
      }
    },
    [api, queryClient],
  )

  // The starting pair is looked up once the visitor has asked for 3D, not behind "Load 3D view".
  const started = phase === 'loading' || phase === 'loaded' || phase === 'error'
  const lookedUp = useRef(false)
  useEffect(() => {
    if (!started || lookedUp.current) return
    lookedUp.current = true
    void resolve(START).then(setTarget)
  }, [started, resolve])

  const choose = (side: Side, pick: Pick) => {
    setPicker(null)
    const next = { ...pair, [side]: pick }
    if (samePair(next, pair) && latest.current.phase !== 'error') return
    setPair(next)
    setLooking(true)
    void resolve(next).then((found) => {
      setLooking(false)
      setTarget(found)
      // After a failure the view is gone: a new attempt opens on the new pair.
      if (latest.current.phase === 'error') dispatch({ type: 'restart', comboId: PLAYGROUND })
      else body.current?.show(found)
    })
  }

  const closePicker = () => {
    const side = picker
    setPicker(null)
    if (side) document.querySelector<HTMLElement>(`[data-chooser="${side}"]`)?.focus({ preventScroll: true })
  }

  // The name row follows the pair drawn; after a failure, the pair that failed.
  const named = (phase === 'error' ? target : (drawn ?? target)) ?? null

  return (
    <WindowShell
      windowId={PLAYGROUND}
      inline
      name={named?.name ?? pairName(START)}
      // No rating: a library combo's rests on its float and seed, which a visitor's own pair
      // need not share.
      rating={null}
      headerExtra={
        named?.href ? (
          <Link
            to={named.href}
            className="shrink-0 text-xs roomy:text-sm text-white/70 underline-offset-2 hover:text-white hover:underline focus-visible:text-white focus-visible:underline"
          >
            In the library
          </Link>
        ) : null
      }
      onClose={onClose}
      Body={PlaygroundBody}
      bodyProps={{
        target,
        bodyRef: body,
        // The section's teaser holds the first load; the view shows from its first frame.
        covered: drawn === null,
        onDrawn: (shown: ViewTarget) => setDrawn(shown as PairTarget),
        chooser: (enabled: boolean) => (
          <Chooser pair={pair} enabled={enabled && !looking} open={picker} onOpen={setPicker} />
        ),
        overlay: picker && (
          <Picker
            key={picker}
            side={picker}
            current={pair[picker]}
            focusSearch={focusSearch}
            cannotDraw={(pick) => state.cannotDraw.has(pairKey({ ...pair, [picker]: pick }))}
            onChoose={(pick) => choose(picker, pick)}
            onClose={closePicker}
          />
        ),
      }}
    />
  )
}

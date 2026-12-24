/** The combo playground: the 3D view on a pair the visitor changes, one glove or knife at a time,
 * always starting on Sport Gloves | Hedge Maze with Karambit | Vanilla. Drawn inside the home
 * section's own box (the window's shell, `inline`), loaded with the window's code on the home
 * page's "Try it in 3D", with the viewer's item indexes.
 *
 * Every pair starts at each finish's lowest float and seed 0, whether or not it is a combo in the
 * library (spec 032: the playground doesn't look). Each item's float and pattern sit beside its
 * choice (`LookControls.tsx`); a new finish keeps the float, inside its range, and goes back to
 * seed 0. A change loads in the same iframe over the last frame; after a failure,
 * the next change starts a new attempt. */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { copyUrl, pictureUrl } from '@/api/images'
import { CatalogImage } from '@/components/CatalogImage'
import { TeaserImage } from '@/components/TeaserImage'
import { count } from '@/usage/count'
import { useCloseViewer } from './open'
import { LookControls, NoLook } from './LookControls'
import { PLAYGROUND, START, kindOf, lookUp, pairKey, pairName, type Pair, type Pick } from './pair'
import { Chooser, Picker, type Side } from './Picker'
import { useViewerState } from './state'
import { type Picture, type ViewTarget } from './target'
import { pairViewerCombo, rangeOf, startLooks, swappedLook, type Look, type Looks } from './viewerItems'
import { WindowBody, WindowShell, type BodyHandle, type ShellProps } from './ViewerWindow'

const CANNOT_DRAW = "This pair couldn't be drawn."

interface PairTarget extends ViewTarget {
  pair: Pair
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

/** A pair's target at its looks: the teaser as the starting pair's picture, the finish pictures
 * for any other. The key is the pair's alone, so what the viewer can't draw is marked by finish. */
function pairTarget(pair: Pair, looks: Looks): PairTarget {
  const start = samePair(pair, START)
  return {
    key: pairKey(pair),
    name: pairName(pair),
    pair,
    rating: null,
    // The catalog and the items are checked to list the same finishes.
    fields: pairViewerCombo(pair, looks)!,
    finishes: pairFinishes(pair),
    picture: start ? teaser : () => <PairPictures pair={pair} />,
  }
}

function PlaygroundBody({
  target,
  bodyRef,
  overlay,
  chooser,
  onDrawn,
  covered,
  ...shell
}: ShellProps & {
  target: PairTarget
  bodyRef: RefObject<BodyHandle | null>
  overlay: ReactNode
  chooser(enabled: boolean, lookLoading: boolean, live: boolean): ReactNode
  onDrawn(target: ViewTarget): void
  covered: boolean
}) {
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
  // The pair and looks asked for and their target, and the one the view shows.
  const [pair, setPair] = useState<Pair>(START)
  const [looks, setLooks] = useState<Looks>(() => startLooks(START))
  const [target, setTarget] = useState<PairTarget>(() => pairTarget(START, startLooks(START)))
  const [drawn, setDrawn] = useState<PairTarget | null>(null)
  const [picker, setPicker] = useState<Side | null>(null)
  const [focusSearch] = useState(() => !touchFirst())
  const body = useRef<BodyHandle>(null)
  const active = state.active?.comboId === PLAYGROUND ? state.active : null
  const phase = active?.phase ?? null
  // The finishes chosen and not drawn yet: each is counted once it is.
  const chosen = useRef<Partial<Pair>>({})
  const latest = useRef({ phase })
  useEffect(() => {
    latest.current = { phase }
  })

  const load = (nextPair: Pair, nextLooks: Looks) => {
    const found = pairTarget(nextPair, nextLooks)
    setPair(nextPair)
    setLooks(nextLooks)
    setTarget(found)
    // After a failure the view is gone: a new attempt opens on the new pair.
    if (latest.current.phase === 'error') dispatch({ type: 'restart', comboId: PLAYGROUND })
    else body.current?.show(found)
  }

  const choose = (side: Side, pick: Pick) => {
    setPicker(null)
    const next = { ...pair, [side]: pick }
    if (samePair(next, pair) && latest.current.phase !== 'error') return
    chosen.current = { ...chosen.current, [side]: pick }
    load(next, { ...looks, [side]: swappedLook(kindOf(side), looks[side], pick) })
  }

  const onDrawn = (shown: PairTarget) => {
    if (drawn === null) count('playground_open')
    for (const side of ['gloves', 'knife'] as const) {
      const pick = chosen.current[side]
      if (!pick || pick.type !== shown.pair[side].type || pick.finish !== shown.pair[side].finish) continue
      count('playground_pick', `${side === 'gloves' ? 'glove' : 'knife'}/${pick.type}/${pick.finish}`)
      delete chosen.current[side]
    }
    setDrawn(shown)
  }

  const changeLook = (side: Side, look: Look) => load(pair, { ...looks, [side]: look })

  const ranges = { gloves: rangeOf('gloves', pair.gloves), knife: rangeOf('knives', pair.knife) }

  /** An item's float and pattern, usable when a choice can load or while its own change loads (a
   * newer one supersedes it); for a Vanilla knife, boxes saying it has none. */
  const looksOf = (side: Side, enabled: boolean, live: boolean) => {
    const range = ranges[side]
    if (!range) return (className: string) => <NoLook className={className} />
    return (className: string) => (
      <LookControls
        // A new finish starts them afresh, dropping a change not sent yet.
        key={`${side}:${pairKey(pair)}`}
        side={side}
        range={range}
        look={looks[side]}
        enabled={enabled}
        live={live}
        onChange={(look) => changeLook(side, look)}
        // While dragging, straight to the view: the playground's looks follow when it's let go.
        onLive={(look) => body.current?.preview(pairTarget(pair, { ...looks, [side]: look }))}
        className={className}
      />
    )
  }

  const closePicker = () => {
    const side = picker
    setPicker(null)
    if (side) document.querySelector<HTMLElement>(`[data-chooser="${side}"]`)?.focus({ preventScroll: true })
  }

  // The name row follows the pair drawn; after a failure, the pair that failed.
  const named = phase === 'error' ? target : (drawn ?? target)

  return (
    <WindowShell
      windowId={PLAYGROUND}
      inline
      name={named.name}
      rating={null}
      onClose={onClose}
      Body={PlaygroundBody}
      bodyProps={{
        target,
        bodyRef: body,
        // The section's teaser holds the first load; the view shows from its first frame.
        covered: drawn === null,
        onDrawn: (shown: ViewTarget) => onDrawn(shown as PairTarget),
        chooser: (enabled: boolean, lookLoading: boolean, live: boolean) => (
          <Chooser
            pair={pair}
            enabled={enabled}
            open={picker}
            onOpen={setPicker}
            looks={{
              gloves: looksOf('gloves', enabled || lookLoading, live),
              knife: looksOf('knife', enabled || lookLoading, live),
            }}
          />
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

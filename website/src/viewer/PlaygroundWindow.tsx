/** The combo playground: the 3D view on a pair the visitor changes, one glove or knife at a time,
 * always starting on Sport Gloves | Hedge Maze with Karambit | Vanilla. Drawn inside the home
 * section's own box (the window's shell, `inline`), loaded with the window's code on the home
 * page's "Try it in 3D", with the viewer's item indexes.
 *
 * Every pair is drawn with each finish's lowest float and no seed, whether or not it is a combo in
 * the library (spec 032: the playground doesn't look). A new pair loads in the same iframe over
 * the last frame; after a failure, the next choice starts a new attempt. */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { copyUrl, pictureUrl } from '@/api/images'
import { CatalogImage } from '@/components/CatalogImage'
import { TeaserImage } from '@/components/TeaserImage'
import { useCloseViewer } from './open'
import { PLAYGROUND, START, lookUp, pairKey, pairName, type Pair, type Pick } from './pair'
import { Chooser, Picker, type Side } from './Picker'
import { useViewerState } from './state'
import { type Picture, type ViewTarget } from './target'
import { pairViewerCombo } from './viewerItems'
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

/** A pair's target: the teaser as the starting pair's picture, the finish pictures for any other. */
function pairTarget(pair: Pair): PairTarget {
  const start = samePair(pair, START)
  return {
    key: pairKey(pair),
    name: pairName(pair),
    pair,
    rating: null,
    // The catalog and the items are checked to list the same finishes.
    fields: pairViewerCombo(pair)!,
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
  chooser(enabled: boolean): ReactNode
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
  // The pair asked for and its target, and the one the view shows.
  const [pair, setPair] = useState<Pair>(START)
  const [target, setTarget] = useState<PairTarget>(() => pairTarget(START))
  const [drawn, setDrawn] = useState<PairTarget | null>(null)
  const [picker, setPicker] = useState<Side | null>(null)
  const [focusSearch] = useState(() => !touchFirst())
  const body = useRef<BodyHandle>(null)
  const active = state.active?.comboId === PLAYGROUND ? state.active : null
  const phase = active?.phase ?? null
  const latest = useRef({ phase })
  useEffect(() => {
    latest.current = { phase }
  })

  const choose = (side: Side, pick: Pick) => {
    setPicker(null)
    const next = { ...pair, [side]: pick }
    if (samePair(next, pair) && latest.current.phase !== 'error') return
    const found = pairTarget(next)
    setPair(next)
    setTarget(found)
    // After a failure the view is gone: a new attempt opens on the new pair.
    if (latest.current.phase === 'error') dispatch({ type: 'restart', comboId: PLAYGROUND })
    else body.current?.show(found)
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
        onDrawn: (shown: ViewTarget) => setDrawn(shown as PairTarget),
        chooser: (enabled: boolean) => (
          <Chooser pair={pair} enabled={enabled} open={picker} onOpen={setPicker} />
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

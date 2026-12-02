/** The home page's second section: the playground's teaser, whose button turns the same box into
 * the 3D view on the starting pair, with its choices and controls. Nothing of the view loads
 * before the click; Close brings the teaser back. */
import { lazy, Suspense, useId } from 'react'
import { useOpenViewer } from '@/viewer/open'
import { PLAYGROUND, START, pairName } from '@/viewer/pair'
import { useViewerState } from '@/viewer/state'
import { hasWebGL2 } from '@/viewer/webgl'
import { PLAYGROUND_HEADING, PLAYGROUND_LINE } from './playgroundText'
import { TeaserImage } from './TeaserImage'

const PlaygroundWindow = lazy(() => import('@/viewer/PlaygroundWindow'))

const PICTURE = 'block w-full h-auto aspect-video object-cover select-none'

export function PlaygroundSection() {
  const [state] = useViewerState()
  const open = useOpenViewer()
  const headingId = useId()
  const offered = open !== null && !state.noWebGL2 && hasWebGL2()
  const playing = state.active?.comboId === PLAYGROUND

  const heading = (
    <h2 id={headingId} className={playing ? 'sr-only' : 'text-3xl md:text-5xl font-semibold text-white'}>
      {PLAYGROUND_HEADING.lead}{' '}
      <span className="text-accent font-bold border-r-4 border-accent bg-accent/10 px-2 py-1">
        {PLAYGROUND_HEADING.accent}
      </span>
    </h2>
  )

  return (
    <section aria-labelledby={headingId} className="px-4 md:px-16 lg:px-44 py-8 md:py-16">
      {playing ? (
        <div className="relative rounded-lg bg-white/5">
          {heading}
          <Suspense fallback={<TeaserImage className={`${PICTURE} rounded-lg`} />}>
            <PlaygroundWindow />
          </Suspense>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-lg bg-white/5">
          <TeaserImage className={PICTURE} />
          <div className="p-4 md:absolute md:inset-x-0 md:top-0 md:px-10 md:pt-10 md:pb-28 md:text-center md:bg-gradient-to-b md:from-black/95 md:via-black/75 md:to-transparent">
            {heading}
            <p className="text-white/80 text-base md:text-lg mt-4 md:max-w-xl md:mx-auto">{PLAYGROUND_LINE}</p>
            <p className="text-white/50 text-sm mt-1">{pairName(START)}</p>
            {offered ? (
              <button
                type="button"
                onClick={() => open(PLAYGROUND)}
                className="mt-4 md:mt-6 min-h-11 px-6 rounded-lg bg-accent text-black font-semibold hover:bg-accent/85 focus-visible:bg-accent/85 cursor-pointer transition-colors"
              >
                Try it in 3D
              </button>
            ) : (
              <p className="mt-4 md:mt-6 text-white/60 text-sm">3D needs a browser with WebGL2.</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

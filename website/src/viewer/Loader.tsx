/** The 3D window's loader: the combo's screenshot blurred and darkened behind, and over it,
 * centred, the glove and knife finish pictures, the combo's name and what goes under them (the
 * bar, or the download warning). The blur is the screenshot's smallest version, blurred once on
 * its own compositing layer, so nothing over it repaints it. */
import type { ReactNode } from 'react'
import { CatalogImage } from '@/components/CatalogImage'
import type { Picture, ViewTarget } from './target'

/** The screenshot's smallest (640 px) version at any pixel density: blurred, nothing more is seen. */
const BLUR_SIZES = '160px'

/** The bar's width at each of the window's sizes. */
export const BAR_WIDTH = 'w-40 roomy:w-56 short:w-32'

export function Backdrop({ target }: { target: ViewTarget }) {
  return (
    <>
      <div data-backdrop className="absolute inset-0 scale-110 blur-[24px] will-change-transform">
        {target.picture('', BLUR_SIZES)}
      </div>
      <div className="absolute inset-0 bg-black/55 will-change-transform" />
    </>
  )
}

/** The centre: the two finish pictures with a "+" between, the name, and `children` under them. */
export function Centre({ target, children }: { target: ViewTarget; children: ReactNode }) {
  return (
    <div
      data-loader-centre
      className="absolute inset-0 flex flex-col items-center justify-center gap-2 roomy:gap-3 short:gap-1.5 p-4 text-center"
    >
      <div className="flex items-center gap-2 roomy:gap-4 short:gap-1.5" aria-hidden>
        <Finish picture={target.finishes.gloves} />
        <span className="text-white/60 text-lg roomy:text-2xl short:text-base font-semibold">+</span>
        <Finish picture={target.finishes.knife} />
      </div>
      <p className="max-w-full roomy:max-w-xl text-white font-semibold text-base roomy:text-xl text-balance line-clamp-2 short:line-clamp-none short:truncate">
        {target.name}
      </p>
      <div className="mt-1 roomy:mt-2 short:mt-0">{children}</div>
    </div>
  )
}

/** A finish picture in its 4:3 box; a picture that can't load leaves the box empty. */
function Finish({ picture }: { picture: Picture }) {
  return (
    <div data-finish className="w-20 roomy:w-32 short:w-14 aspect-[4/3]">
      <CatalogImage
        src={picture.src}
        fallback={picture.fallback}
        alt=""
        className="w-full h-full object-contain select-none"
        draggable={false}
      />
    </div>
  )
}

/** Everything while the first load runs: the blurred screenshot and the centre. */
export function LoadingLayer({ target, children }: { target: ViewTarget; children: ReactNode }) {
  return (
    <>
      <Backdrop target={target} />
      <Centre target={target}>{children}</Centre>
    </>
  )
}

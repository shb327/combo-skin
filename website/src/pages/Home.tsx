import { Hero } from "../components/Hero.tsx"
import { PlaygroundSection } from '@/components/PlaygroundSection'
import { TalkSection } from '@/components/TalkSection'
import { PLAYGROUND } from '@/viewer/pair'
import { WindowHost } from '@/viewer/ViewerHost'
import karambit from '@/assets/karambit.svg'
import { useDocumentTitle } from '@/meta/useDocumentTitle'

export function Home() {
  useDocumentTitle({ page: 'home' })
  return (
    <WindowHost
      ready
      address={false}
      idFor={() => null}
      paramFor={() => PLAYGROUND}
    >
      <Hero />
      <PlaygroundSection />
      <section className="px-4 md:px-16 lg:px-44 pt-16 md:pt-48 py-8 md:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-16">
          <div>
            <div className="flex items-center gap-2">
              <img src={karambit} alt="" className="h-6" />
              <h2 className="text-[28px] leading-9 font-semibold text-accent">About Us</h2>
            </div>
            <p className="text-4xl max-md:leading-[54px] font-semibold text-white mt-4">The story behind <span className="text-accent font-bold border-r-4 border-accent bg-accent/10 px-2 py-1 max-md:py-0.5">combo.skin</span><br />and its mission</p>
          </div>

          <div className="space-y-4 text-[17px] text-white/80 leading-relaxed">
            <p>
              COMBO.SKIN is a passion project imagined, built, and maintained by a <span className="text-white font-semibold">single developer</span>{' '}
              in my spare time alongside my regular work. What started as a personal tool to find
              matching glove and knife combinations has grown into something I hope the CS2 community
              finds useful.
            </p>
            <p>
              As a solo project, growth depends on community support. I'm actively seeking partnerships
              with skin marketplaces and CS2 content creators to help expand the platform and bring
              more value to users.
            </p>
            <p>
              There's a long roadmap of features in the works: price integrations, live inspects,
              weapon combos, and plenty more I'm keeping under wraps for now. <span className="text-white font-semibold">Stay tuned.</span>
            </p>
          </div>
        </div>
      </section>

      <TalkSection />
    </WindowHost>
  )
}

import { useMeta } from "@/api/hooks"
import bin from "@/assets/objects/bin.webp"
import bicycle from "@/assets/objects/bicycle.webp"
import fountain from "@/assets/objects/fountain.webp"
import house from "@/assets/objects/house.webp"
import parasol from "@/assets/objects/parasol.webp"
import solar from "@/assets/objects/solar.webp"
import tree from "@/assets/objects/tree.webp"
import { Arrive } from "@/components/site/arrive"
import { Depth } from "@/components/site/depth"
import { Mascot } from "@/components/site/mascot"
import { SectionHeading } from "@/components/site/section-heading"
import { SiteLink } from "@/components/site/site-link"
import { Sketch } from "@/components/site/sketch"
import { topicPath } from "@/lib/address"
import { promiseOf, type CityPromise } from "@/lib/promises"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

/** A thing for each topic, all on the same base, so at one width they have one scale; the ones without a picture yet stand there as their own blueprint. */
const MODELS: Record<string, { picture: string; height: number }> = {
  green: { picture: tree, height: 480 },
  move: { picture: bicycle, height: 406 },
  water: { picture: fountain, height: 530 },
  heat: { picture: parasol, height: 430 },
  energy: { picture: solar, height: 352 },
  homes: { picture: house, height: 441 },
  waste: { picture: bin, height: 383 },
}

const HOVERED = "transition-[translate] duration-500 ease-settle group-hover:-translate-y-1.5"

/** One promise of each topic, by the id of a mention, in plain words. */
const FOR_EXAMPLE: Record<string, { id: number; says: string }> = {
  green: { id: 273, says: "Residents can adopt a tree and look after it for three years." },
  energy: { id: 495, says: "Energy-saving contests for council buildings." },
  homes: { id: 96, says: "Low-income households get help paying for renovation." },
  move: { id: 496, says: "The council will look into a car-free day on a busy street." },
  heat: { id: 319, says: "Misting gates on public squares for hot days." },
  waste: { id: 498, says: "The council organises its own litter picks." },
  water: { id: 637, says: "Empty building plots must handle their own rainwater." },
  people: { id: 488, says: "Climate awareness in local schools and nurseries." },
}

/** What the council's promises are about: a thing for each topic, on a shelf. */
export function Shelf({ promises, picked }: { promises: CityPromise[]; picked: CityPromise[] }) {
  const topics = (useMeta().data?.topics ?? []).flatMap((topic) => {
    const count = promises.filter((p) => p.topic === topic.code).length
    return count ? [{ ...topic, count }] : []
  })
  if (!topics.length) return null
  return (
    <section aria-labelledby="shelf" className="mx-auto mb-10 max-w-[75rem] px-6 pt-20 narrow:mb-0 narrow:px-4.5 narrow:pt-12">
      <SectionHeading id="shelf" title="What the council promised">Pick a topic to see the promises in it.</SectionHeading>
      <ul className="grid grid-cols-4 gap-x-5 gap-y-7 narrow:grid-cols-2 narrow:gap-3.5">
        {topics.map(({ code, label, count }, i) => {
          const { icon: Icon, color } = topicLook(code)
          const model = MODELS[code]
          const example = FOR_EXAMPLE[code]
          return (
            <li key={code}>
              <Arrive order={i % 4} className="h-full">
                <SiteLink to={topicPath(code)} className="group panel flex h-full flex-col overflow-clip transition-transform duration-150 active:scale-[0.98]">
                  <span style={{ background: color }} className="light relative grid h-50 items-end justify-items-center overflow-clip pb-3.5 text-ink narrow:h-36 narrow:pb-3">
                    {model
                      ? <Depth by={12}><img src={model.picture} alt="" loading="lazy" width={420} height={model.height} className={cn(HOVERED, "h-auto w-35 drop-shadow-lying narrow:w-25")} /></Depth>
                      : code === "people" ? <Depth by={12}><Mascot size={106} mood="wave" className={cn(HOVERED, "narrow:w-20")} /></Depth>
                      : (
                        <span className={cn(HOVERED, "blueprint relative grid size-31 place-items-center rounded-[2px] shadow-paper narrow:size-23")}>
                          <Sketch width={120} height={120} strokeWidth={1.2} seed={i + 2} className="absolute inset-0 size-full text-white/50" draw={(p, s) => [p.circle(60, 60, 92, s), p.line(8, 60, 112, 60, s), p.line(60, 8, 60, 112, s)]} />
                          <Icon className="size-14 narrow:size-10" strokeWidth={1.4} aria-hidden="true" />
                        </span>
                      )}
                  </span>
                  <span className="flex flex-1 flex-col p-5 narrow:p-3.5">
                    <b className="flex items-baseline justify-between gap-2 text-[1.1875rem] leading-tight font-[670] tracking-[-0.035em] narrow:text-[1.0625rem]">{label}<span className="shrink-0 whitespace-nowrap font-hand text-[1.0625rem] font-normal tracking-normal text-muted-foreground"><span className="sr-only">promises: </span>{count}</span></b>
                    {example && promiseOf(picked, example.id) && <span className="mt-2 text-[1.0625rem] leading-[1.35] text-foreground/80 narrow:text-base">{example.says}</span>}
                  </span>
                </SiteLink>
              </Arrive>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

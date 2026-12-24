import { useMemo, useState } from "react"
import { Tabs } from "@base-ui/react/tabs"
import { AnimatePresence, motion } from "motion/react"

import drawerPicture from "@/assets/objects/drawer.webp"
import { SourceText } from "@/components/bilingual"
import { Arrive } from "@/components/site/arrive"
import { SectionHeading } from "@/components/site/section-heading"
import { counted } from "@/lib/labels"
import { FADE, LAND } from "@/lib/motion"
import type { CityPromise } from "@/lib/promises"
import { pagesConfirmed } from "@/lib/trail"

type Drawer = { site: string; name: string; inside: string; example: string; means: string }

const REST = "and a few smaller ones"

const DRAWERS: Drawer[] = [
  { site: "jozsefvaros.hu", name: "The district’s own site", inside: "News, tenders and reports. Most of what we find comes from here.", example: "Hat kerületi intézmény épületére terveztet napelemes rendszert a Józsefvárosi Önkormányzat", means: "Solar panels planned for six district buildings" },
  { site: "reszvetel.jozsefvaros.hu", name: "Public consultations", inside: "Where the district asks residents before it decides.", example: "Az önkormányzati bérlakásokban élők lakbérének átalakítását tervezzük, mondja el véleményét Ön is!", means: "We’re changing the rent in council flats, tell us what you think" },
  { site: "rev8.hu", name: "The development company", inside: "Rév8 is the company behind the district’s urban renewal, so streets, squares and houses.", example: "2022. évi közszolgáltatási szerződés, 1. sz. módosítás", means: "Public service contract, first amendment" },
  { site: REST, name: "Everything else", inside: "The budget site, council flats, public order.", example: "Józsefváros közérthető költségvetése", means: "The district’s budget in plain words" },
]

/** The websites the search looks through, as drawers one can pull out. */
export function Cabinet({ promises }: { promises: CityPromise[] }) {
  const [open, setOpen] = useState(DRAWERS[0].site)
  const drawer = DRAWERS.find((d) => d.site === open)!
  const confirmed = useMemo(() => {
    const bySite = pagesConfirmed(promises.map((p) => p.row))
    const own = DRAWERS.map(({ site }) => bySite.get(site) ?? 0)
    const all = [...bySite.values()].reduce((sum, n) => sum + n, 0)
    // the last drawer has what the others don't
    return new Map(DRAWERS.map(({ site }, i) => [site, site === REST ? all - own.reduce((sum, n) => sum + n, 0) : own[i]]))
  }, [promises])
  return (
    <section aria-labelledby="cabinet" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="cabinet" title="Where it looks">We only search official websites. Open a drawer to see what each one has.</SectionHeading>
      <Tabs.Root value={open} onValueChange={setOpen} orientation="vertical" className="mx-auto grid max-w-230 grid-cols-[1fr_1.15fr] items-center narrow:grid-cols-1 narrow:gap-6">
        <Tabs.List className="light relative z-1 grid gap-2.5 rounded-xl bg-(--sand-8) p-3.5 shadow-paper brightness-(--paper-light)">
          {DRAWERS.map(({ site, name }) => (
            <Tabs.Tab key={site} value={site} className="flex min-h-22 items-center gap-4 rounded-md bg-linear-to-b from-(--sand-3) to-(--sand-5) px-5 text-left text-ink shadow-[inset_0_1px_0_#fff,0_2px_3px_#0003] transition-[translate,box-shadow] duration-350 ease-settle data-active:translate-x-5 data-active:shadow-[inset_0_1px_0_#fff,0_6px_12px_-2px_#0005] narrow:min-h-18 narrow:px-4 narrow:data-active:translate-x-2">
              <span className="min-w-0 flex-1 rounded-[3px] bg-white px-3 py-1.5 shadow-[0_0_0_2px_var(--sand-9)]">
                <b className="block text-[1.0625rem] leading-tight font-[660] tracking-[-0.03em]">{name}</b>
                <span className="block font-hand text-[0.9375rem] leading-tight text-(--sand-11)">{site}</span>
              </span>
              <span className="h-2.5 w-11 rounded-full bg-(--sand-11) shadow-[0_3px_3px_#0004,inset_0_1px_1px_#fff8]" aria-hidden="true" />
              <span className="sr-only">{counted(confirmed.get(site)!, "page")} confirmed</span>
            </Tabs.Tab>
          ))}
        </Tabs.List>
        <Tabs.Panel value={open} className="relative -ml-3 grid min-h-84 *:[grid-area:1/1] narrow:ml-0 narrow:min-h-90">
          <AnimatePresence initial={false}>
            <motion.div key={open} className="light grid content-center gap-3 rounded-r-[3px] bg-white p-9 pl-14 text-foreground shadow-paper brightness-(--paper-light) narrow:rounded-[3px] narrow:p-6" initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.2 } }} transition={{ ...LAND, opacity: FADE }}>
              <p className="text-[4rem] leading-none font-[680] tracking-[-0.06em]">{confirmed.get(open)}<span className="ml-2.5 text-[1.1875rem] font-[620] tracking-[-0.03em]">{confirmed.get(open) === 1 ? "page" : "pages"} confirmed so far</span></p>
              <p className="text-[1.1875rem] leading-[1.4]">{drawer.inside}</p>
              <p className="border-l-3 border-mark pl-3.5 leading-[1.35]"><SourceText className="font-source text-[1.0625rem]">{drawer.example}</SourceText><span className="mt-1 block font-hand text-base text-muted-foreground">{drawer.means}</span></p>
            </motion.div>
          </AnimatePresence>
          <Arrive tilt={0} className="pointer-events-none absolute -top-33 -right-20 z-2 w-62 narrow:hidden"><img src={drawerPicture} alt="" loading="lazy" width={760} height={701} className="h-auto w-full drop-shadow-lying" /></Arrive>
        </Tabs.Panel>
      </Tabs.Root>
    </section>
  )
}

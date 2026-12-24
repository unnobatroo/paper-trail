import badge from "@/assets/objects/badge.webp"
import { Doodle } from "@/components/site/doodle"
import { Arrive } from "@/components/site/arrive"
import { SectionHeading } from "@/components/site/section-heading"
import { Sketch } from "@/components/site/sketch"
import { Thing } from "@/components/site/thing"

const CARD = "light rounded-xl bg-white text-foreground shadow-paper brightness-(--paper-light)"

/** The maker in a few things, at one scale: a ticket, a student card, a conference badge and a tape. */
export function Belongings() {
  return (
    <section aria-labelledby="bag" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="bag" title="About me" />
      <ul className="grid grid-cols-[1fr_auto_auto] grid-rows-[auto_auto] items-center gap-x-8 gap-y-9 tight:gap-x-4 narrow:grid-cols-1 narrow:gap-7">
        <li><Arrive tilt={-2}><Ticket /></Arrive></li>
        <li className="col-start-1 row-start-2 justify-self-end narrow:col-auto narrow:row-auto narrow:justify-self-center"><Arrive order={1} tilt={2}><StudentCard /></Arrive></li>
        <li className="col-start-2 row-span-2 row-start-1 justify-self-center narrow:col-auto narrow:row-auto"><Arrive order={2} tilt={-1}><Badge /></Arrive></li>
        <li className="col-start-3 row-span-2 row-start-1 narrow:col-auto narrow:row-auto narrow:justify-self-center"><Arrive order={3} tilt={4}><Tape /></Arrive></li>
      </ul>
    </section>
  )
}

function Ticket() {
  return (
    <div className="light grid grid-cols-[1fr_auto] rounded-xl text-ink shadow-paper brightness-(--paper-light)">
      <div className="rounded-l-xl bg-(--sky-4) p-5.5 max-[23.4rem]:p-4">
        <p className="mb-3 text-sm font-[620]">One way</p>
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <p><b className="block text-[2rem] leading-none font-[760] tracking-[-0.04em]">TAS</b>Tashkent</p>
          <Sketch width={120} height={24} strokeWidth={2} className="w-full" draw={(p, s) => [p.curve([[4, 18], [40, 5], [80, 5], [114, 18]], s), p.linearPath([[104, 8], [115, 18], [101, 20]], s)]} />
          <p className="text-right"><b className="block text-[2rem] leading-none font-[760] tracking-[-0.04em]">BUD</b>Budapest</p>
        </div>
      </div>
      <div className="grid content-between rounded-r-xl border-l-2 border-dashed border-(--sky-8) bg-(--sky-4) p-5.5 max-[23.4rem]:p-4">
        <p className="text-sm font-[620]">Roots</p>
        <p className="max-w-24 font-hand text-[1.0625rem] leading-tight">Khorezm</p>
      </div>
    </div>
  )
}

function StudentCard() {
  return (
    <div className={`${CARD} w-66 overflow-clip`}>
      <p className="bg-(--indigo-11) px-4 py-1.5 text-[0.9375rem] font-[650] text-white">Student</p>
      <div className="grid grid-cols-[3.5rem_1fr] items-center gap-3 p-4">
        <span className="grid h-18 place-items-center rounded-md bg-(--sand-4)"><Doodle name="user" className="h-9" /></span>
        <p className="text-[0.875rem] leading-[1.35]"><b className="mb-1 block text-[1.0625rem] leading-tight font-[680] tracking-[-0.035em]">Jaloliddin Ismailov</b>Computer science, bachelor’s<br />ELTE, Budapest</p>
      </div>
    </div>
  )
}

function Badge() {
  return (
    <div className="relative w-70 brightness-(--paper-light)">
      <img src={badge} alt="" loading="lazy" width={560} height={1047} className="h-auto w-full drop-shadow-lying" />
      {/* on the blank card of the picture */}
      <div className="light absolute top-[60.5%] left-[26.5%] grid h-[37%] w-[52%] content-center text-center text-foreground">
        <p className="text-[2.5rem] leading-none font-[780] tracking-[-0.06em]">SB64</p>
        <p className="mt-1.5 text-[0.9375rem] leading-[1.25]">UN climate talks<br />Bonn, June 2026</p>
        <p className="mt-3 border-t-2 border-dashed px-3 pt-2.5 font-hand text-base leading-tight text-balance">where the idea came from</p>
      </div>
    </div>
  )
}

function Tape() {
  return (
    <div className="relative w-72.5 tight:w-56 brightness-(--paper-light)">
      <Thing name="cassette" className="w-full drop-shadow-lying" />
      <div className="light absolute inset-x-[12%] top-[12%] text-foreground">
        <p className="border-b border-(--sand-8) font-hand text-[1.625rem] leading-none">Hozier</p>
      </div>
      <p className="light absolute inset-x-[12%] top-[60%] flex justify-between font-hand text-base leading-none text-foreground"><span>side A</span><span>on repeat</span></p>
    </div>
  )
}

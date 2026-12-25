import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react"
import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig, useSpring } from "motion/react"

import glad from "@/assets/objects/paper-glad.webp"
import lost from "@/assets/objects/paper-lost.webp"
import shrug from "@/assets/objects/paper-shrug.webp"
import search from "@/assets/objects/paper-search.webp"
import wave from "@/assets/objects/paper-wave.webp"
import calm from "@/assets/objects/paper.webp"
import { useLoaded } from "@/hooks/use-loaded"
import { FADE, TRAIL } from "@/lib/motion"
import { cn } from "@/lib/utils"

type Point = { x: number; y: number }

/** How far the eyes go, and how far away something has to be for that. */
const REACH = { x: 7, y: 6, from: 160 }

/**
 * Each picture in pixels, and where the sheet of paper lies on it. What sticks out beside the paper
 * is an arm: the character is sized and placed by its paper, so only the arms change with its mood.
 */
const POSES = {
  calm: { picture: calm, width: 436, height: 560, paper: { left: 2, width: 432 } },
  glad: { picture: glad, width: 435, height: 560, paper: { left: 4, width: 428 } },
  lost: { picture: lost, width: 443, height: 560, paper: { left: 18, width: 407 } },
  wave: { picture: wave, width: 583, height: 620, paper: { left: 99, width: 483 } },
  shrug: { picture: shrug, width: 680, height: 618, paper: { left: 104, width: 479 } },
  search: { picture: search, width: 611, height: 620, paper: { left: 122, width: 489 } },
}
/** In pixels: smaller than this, the paper of the picture can't be seen. */
const PICTURED_FROM = 70

type Props = {
  /** The width of its paper in pixels; arms come on top. */
  size: number
  /** What it looks at instead of the pointer. */
  lookAt?: () => Point | undefined
  /** The one on its page that walks over to the next page. */
  travels?: boolean
  /** Glad about proof, lost: it can't find something and looks around for it; or waving, with a magnifying glass, or with nothing to say. */
  mood?: keyof typeof POSES
  className?: string
}

/** The sheet of paper that reads along: its eyes follow the pointer, or what it is told to look at. */
export function Mascot({ size, lookAt, mood = "calm", travels, className }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const still = useReducedMotionConfig()
  // only one at a time can have the name, and the page left behind is still fading out
  const goes = useIsPresent() && travels && !still
  // the old pose stays until the picture of the new one is there
  const [pose, setPose] = useState(mood)
  useEffect(() => {
    const next = new Image()
    next.onload = () => setPose(mood)
    next.src = POSES[mood].picture
    return () => {
      next.onload = null
    }
  }, [mood])
  // the eyes never come before their paper
  const [loaded, img] = useLoaded()
  const x = useSpring(0, TRAIL)
  const y = useSpring(0, TRAIL)

  useEffect(() => {
    if (still) return
    const aim = (to: Point) => {
      const face = ref.current?.getBoundingClientRect()
      if (!face) return
      const dx = to.x - (face.x + face.width / 2)
      const dy = to.y - (face.y + face.height / 2)
      const distance = Math.hypot(dx, dy) || 1
      const reach = Math.min(1, distance / REACH.from)
      x.set((dx / distance) * REACH.x * reach)
      y.set((dy / distance) * REACH.y * reach)
    }
    if (lookAt) {
      const follow = () => {
        const point = lookAt()
        if (point) aim(point)
      }
      follow()
      const timer = setInterval(follow, 80)
      return () => clearInterval(timer)
    }
    const follow = (e: PointerEvent) => aim({ x: e.clientX, y: e.clientY })
    window.addEventListener("pointermove", follow, { passive: true })
    return () => window.removeEventListener("pointermove", follow)
  }, [lookAt, still, x, y])

  const eyes = (
    <motion.g style={{ x, y }}>
      <g className={cn("origin-[46px_54px]", mood === "lost" ? "animate-dart" : "animate-blink")} fill="var(--ink)">
        <rect x="28" y="42" width="11" height="25" rx="5.5" />
        <rect x="54" y="42" width="11" height="25" rx="5.5" />
      </g>
    </motion.g>
  )
  if (size < PICTURED_FROM) return <Logo ref={ref} size={size} className={className}>{eyes}</Logo>
  const { picture, paper, ...natural } = POSES[pose]
  return (
    <span
      aria-hidden="true"
      style={{ "--size": `${size}px`, viewTransitionName: goes ? "character" : undefined } as CSSProperties}
      className={cn("relative block aspect-[27/35] w-(--size) shrink-0 transition-opacity duration-350 drop-shadow-[0_1px_1px_#00000026] drop-shadow-[0_12px_12px_#00000030] dark:brightness-94", !loaded && "opacity-0", className)}
    >
      <AnimatePresence initial={false}>
        {/* a new pose comes up over the old one, which only goes once it is covered: the paper never shows through */}
        <motion.img
          {...img}
          key={pose}
          src={picture}
          alt=""
          {...natural}
          draggable={false}
          style={{ left: `${(-paper.left / paper.width) * 100}%`, width: `${(natural.width / paper.width) * 100}%`, y: "-50%" }}
          className="absolute top-1/2 h-auto max-w-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: FADE }}
          exit={{ opacity: 0, transition: { ...FADE, delay: FADE.duration / 2 } }}
        />
      </AnimatePresence>
      <svg ref={ref} viewBox="0 0 96 112" className={cn("absolute top-[2%] left-[4%] w-[94%] overflow-visible transition-transform duration-350", mood === "lost" && "rotate-6")}>{eyes}</svg>
    </span>
  )
}

/** The character as a drawing: sharp at the size of a word, where a picture of paper is not. */
function Logo({ ref, size, className, children }: { ref: Ref<SVGSVGElement>; size: number; className?: string; children: ReactNode }) {
  const id = useId()
  return (
    <svg ref={ref} viewBox="0 0 96 112" width={size} height={(size * 112) / 96} aria-hidden="true" className={cn("shrink-0 overflow-visible", className)}>
      <defs>
        <linearGradient id={`${id}sheet`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#f1f1f1" />
        </linearGradient>
        <linearGradient id={`${id}fold`} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#fff" />
          <stop offset="1" stopColor="#cfcfcf" />
        </linearGradient>
      </defs>
      <g stroke="var(--ink)" strokeWidth="4.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M12 3h50.5c2.4 0 4.6.9 6.3 2.6l20.6 20.6c1.7 1.7 2.6 3.9 2.6 6.3V100a9 9 0 0 1-9 9H12a9 9 0 0 1-9-9V12a9 9 0 0 1 9-9Z" fill={`url(#${id}sheet)`} />
        <path d="M63 4.5v18.5a9 9 0 0 0 9 9h18.5" fill={`url(#${id}fold)`} />
      </g>
      <path d="M21 88h54" stroke="var(--mark)" strokeWidth="11" strokeLinecap="round" />
      {children}
    </svg>
  )
}

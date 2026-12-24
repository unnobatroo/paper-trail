import { useEffect, useId, useRef, type CSSProperties, type ReactNode, type Ref } from "react"
import { motion, useReducedMotion, useSpring } from "motion/react"

import glad from "@/assets/objects/paper-glad.webp"
import lost from "@/assets/objects/paper-lost.webp"
import calm from "@/assets/objects/paper.webp"
import { useLoaded } from "@/hooks/use-loaded"
import { cn } from "@/lib/utils"

type Point = { x: number; y: number }

const SPRING = { stiffness: 420, damping: 32 }
/** How far the eyes go, and how far away something has to be for that. */
const REACH = { x: 7, y: 6, from: 160 }

const POSES = { calm, glad, lost }
/** In pixels: smaller than this, the paper of the picture can't be seen. */
const PICTURED_FROM = 70

type Props = {
  /** Its width in pixels. */
  size: number
  /** What it looks at instead of the pointer. */
  lookAt?: () => Point | undefined
  /** Glad about proof, or lost: it can't find something and looks around for it. */
  mood?: keyof typeof POSES
  className?: string
}

/** The sheet of paper that reads along: its eyes follow the pointer, or what it is told to look at. */
export function Mascot({ size, lookAt, mood = "calm", className }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const still = useReducedMotion()
  // the eyes never come before their paper
  const [loaded, picture] = useLoaded()
  const x = useSpring(0, SPRING)
  const y = useSpring(0, SPRING)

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
  return (
    <span
      aria-hidden="true"
      style={{ "--size": `${size}px` } as CSSProperties}
      className={cn("relative block w-(--size) shrink-0 transition-opacity duration-200 drop-shadow-[0_1px_1px_#00000026] drop-shadow-[0_12px_12px_#00000030] dark:brightness-94", !loaded && "opacity-0", className)}
    >
      <img {...picture} src={POSES[mood]} alt="" width={436} height={560} draggable={false} className="block h-auto w-full" />
      <svg ref={ref} viewBox="0 0 96 112" className={cn("absolute top-[2%] left-[4%] w-[94%] overflow-visible", mood === "lost" && "rotate-6")}>{eyes}</svg>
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

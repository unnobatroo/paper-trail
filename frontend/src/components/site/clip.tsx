import { Thing } from "@/components/site/thing"

type Props = {
  /** How far along the edge it sits, in percent from the left. */
  at?: number
}

/** A binder clip on the upper edge of a sheet. Only the lower part of its body lies on the sheet, so it covers little of it. As large as it really is beside the other things. */
export function Clip({ at = 50 }: Props) {
  return <Thing name="clip" style={{ left: `${at}%` }} className="absolute top-0 z-4 -translate-x-1/2 -translate-y-[78%] drop-shadow-near dark:brightness-150" />
}

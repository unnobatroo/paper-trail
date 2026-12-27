import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Glass } from "@/components/glass"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full text-base font-semibold whitespace-nowrap select-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "gel font-bold disabled:bg-soft disabled:bg-none disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none",
        /** The main one on yellow paper. */
        ink: "bg-ink font-bold text-white transition-[background-color,scale] hover:bg-[#3d3b34] active:scale-[0.97] disabled:bg-ink/10 disabled:text-ink/60 disabled:opacity-100",
        outline: "edged bg-card text-foreground aria-expanded:bg-soft",
        secondary: "edged bg-card text-foreground active:scale-[0.97] aria-expanded:bg-soft",
        // over something that shows through. Button lays the glass itself, a link brings its own `Glass`
        glass: "relative isolate edged text-foreground active:scale-[0.97]",
        ghost:
          "text-muted-foreground transition-colors hover:bg-soft hover:text-foreground aria-expanded:bg-soft aria-expanded:text-foreground",
        destructive:
          "edged bg-card text-destructive",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9.5 gap-2 px-3.5",
        xs: "h-6 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3 text-sm [&_svg:not([class*='size-'])]:size-4",
        lg: "h-11 gap-2 px-5",
        icon: "size-9.5",
        "icon-xs":
          "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7",
        "icon-lg": "size-11 [&_svg:not([class*='size-'])]:size-4.5",
        // the public pages, whose words are larger
        pill: "h-12 gap-2.25 px-5 text-lg [&_svg]:stroke-[2.4] [&_svg:not([class*='size-'])]:size-4.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {variant === "glass" && <Glass radius={size === "pill" ? 24 : 22} />}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }

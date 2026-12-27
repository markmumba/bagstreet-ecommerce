"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { ArrowLeft, XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { useIsMobile } from "@/hooks/use-mobile"
import { useOverlayHistory } from "@/lib/overlay-history"

/**
 * Closing on a phone: Back closes the overlay, and with unsaved changes (`dirty`) closing asks
 * first. Wider screens close straight away, as before.
 */
function usePhoneClose({ open, onOpenChange, dirty = false }: {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  dirty?: boolean
}) {
  const guarded = useIsMobile() && dirty && !!open
  const [asking, setAsking] = React.useState(false)
  const requestClose = () => (guarded ? setAsking(true) : onOpenChange?.(false))
  useOverlayHistory(!!open, requestClose)

  React.useEffect(() => {
    if (!guarded) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [guarded])

  return {
    handleOpenChange: (next: boolean) => (next ? onOpenChange?.(true) : requestClose()),
    discardPrompt: (
      <Dialog open={asking && !!open} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard your changes?</DialogTitle>
            <DialogDescription>What you changed here hasn’t been saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAsking(false)}>Keep editing</Button>
            <Button variant="destructive" onClick={() => { setAsking(false); onOpenChange?.(false) }}>Discard</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  }
}

function Dialog({
  dirty,
  onOpenChange,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root> & { dirty?: boolean }) {
  const { handleOpenChange, discardPrompt } = usePhoneClose({ open: props.open, onOpenChange, dirty })
  return (
    <>
      <DialogPrimitive.Root data-slot="dialog" onOpenChange={handleOpenChange} {...props} />
      {dirty && props.open && discardPrompt}
    </>
  )
}

/** On a phone, start at the top of what opened: no field, so the keyboard stays down, and no ring on Back. */
const focusContent = (event: Event) => {
  event.preventDefault()
  ;(event.currentTarget as HTMLElement).focus()
}

/** First thing on a full-screen phone page: goes back, stays in view while the page scrolls. */
function PhonePageBack() {
  return (
    <div className="phone-page-back">
      <DialogPrimitive.Close className="flex size-11 items-center justify-center rounded-full active:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
        <ArrowLeft className="size-5" />
        <span className="sr-only">Back</span>
      </DialogPrimitive.Close>
    </div>
  )
}

/** The bar at the top of a phone sheet: drag it down, or tap it, to close. */
function PhoneSheetHandle() {
  const drag = React.useRef<{ y: number; time: number; moved: number } | null>(null)
  const sheetOf = (el: HTMLElement) => el.closest<HTMLElement>(".phone-sheet")

  const release = (event: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const start = drag.current
    const sheet = sheetOf(event.currentTarget)
    drag.current = null
    if (!start || !sheet) return
    const speed = start.moved / Math.max(1, event.timeStamp - start.time)
    // Closing starts from where the finger left the sheet; otherwise it settles back.
    if (!cancelled && (start.moved > 110 || (start.moved > 20 && speed > 0.5))) return event.currentTarget.click()
    sheet.style.transition = "translate var(--motion-drawer) var(--motion-ease-drawer)"
    sheet.style.translate = ""
  }

  return (
    <DialogPrimitive.Close
      className="phone-sheet-handle"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { y: event.clientY, time: event.timeStamp, moved: 0 }
      }}
      onPointerMove={(event) => {
        const sheet = sheetOf(event.currentTarget)
        if (!drag.current || !sheet) return
        drag.current.moved = Math.max(0, event.clientY - drag.current.y)
        sheet.style.transition = "none"
        sheet.style.translate = `0 ${drag.current.moved}px`
      }}
      onPointerUp={(event) => release(event)}
      onPointerCancel={(event) => release(event, true)}
    >
      <span className="sr-only">Close</span>
    </DialogPrimitive.Close>
  )
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "ui-overlay fixed inset-0 z-50 bg-black/50",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  overlayClassName,
  phone = "sheet",
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  overlayClassName?: string
  /** On phones: a bottom sheet for short questions, or a full-screen page for editing. */
  phone?: "sheet" | "page"
}) {
  const isMobile = useIsMobile()
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay className={overlayClassName} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "ui-dialog bg-background fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border p-6 shadow-lg outline-none sm:max-w-lg",
          className,
          phone === "page" ? "phone-page" : "phone-sheet"
        )}
        onOpenAutoFocus={isMobile ? focusContent : undefined}
        {...props}
      >
        {isMobile && (phone === "page" ? <PhonePageBack /> : <PhoneSheetHandle />)}
        {children}
        {showCloseButton && !isMobile && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">Close</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
  focusContent,
  PhonePageBack,
  usePhoneClose,
}

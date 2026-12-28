import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/** A decision on many at once, put to the reviewer before it is made. */
export type Question = { title: string; body: string; action: string; reject?: boolean; onConfirm: () => void }

/** Asks before a bulk decision: there is no undo, and one click decides them all. */
export function ConfirmDialog({ question, onClose }: { question: Question | null; onClose: () => void }) {
  return (
    <Dialog open={question !== null} onOpenChange={(open) => !open && onClose()}>
      {question && (
        <DialogContent clipAt={58} showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{question.title}</DialogTitle>
            <DialogDescription>{question.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant={question.reject ? "destructive" : "default"}
              onClick={() => {
                question.onConfirm()
                onClose()
              }}
            >
              {question.action}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}

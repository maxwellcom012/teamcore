import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function SequenceChoiceDialog({
  open,
  onOpenChange,
  onSequence,
  onSingle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSequence: () => void;
  onSingle: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>Is this pass part of a sequence?</AlertDialogTitle>
          <AlertDialogDescription>
            Choose Yes to keep the receiver, pitch path, and video timing connected to the next action.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:space-x-0">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="outline" onClick={onSingle}>No — single event</Button>
          <Button onClick={onSequence}>Yes — start sequence</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
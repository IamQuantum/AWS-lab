import { AlertDialog } from "radix-ui";
import { Button } from "@/components/ui/button";
import { useLab } from "@/store/labStore";
import { SANDBOX } from "@/store/records";

// Reset throws work away, so it asks first. The dialog focuses Cancel and hands focus back when it closes.
export function ResetButton() {
  const sandbox = useLab((s) => s.activeId === SANDBOX);
  const resetActive = useLab((s) => s.resetActive);
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger asChild><Button variant="outline" size="sm">Reset</Button></AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-50 bg-bg/70" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-[var(--radius)] border border-control bg-panel p-4 text-sm text-text">
          <AlertDialog.Title className="font-semibold">{sandbox ? "Reset the sandbox?" : "Reset this lab?"}</AlertDialog.Title>
          <AlertDialog.Description className="text-text-secondary">This erases everything you have built here and starts again.</AlertDialog.Description>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="outline" size="sm">Cancel</Button></AlertDialog.Cancel>
            <AlertDialog.Action asChild><Button size="sm" onClick={resetActive}>Reset</Button></AlertDialog.Action>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

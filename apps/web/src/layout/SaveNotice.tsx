import { useLab } from "@/store/labStore";

// The live region is always on the page: one created together with its text is often not announced.
export function SaveNotice() {
  const problem = useLab((s) => s.saveProblem);
  return (
    <div aria-live="polite">
      {problem && (
        <p className="border-b border-divider bg-panel px-3 py-1.5 text-xs text-text-secondary">
          Progress can't be saved right now. Reload the page to try again.
        </p>
      )}
    </div>
  );
}

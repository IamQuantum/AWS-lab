import { useCallback, useState } from "react";
import { ConsoleTabs } from "@/console/ConsoleTabs";
import { DetailsSheet } from "@/details/DetailsSheet";
import { Diagram } from "@/diagram/Diagram";
import { StepsPane } from "@/labs/StepsPane";
import { LabLayout } from "@/layout/LabLayout";
import { useLab } from "@/store/labStore";
import { useClock } from "@/store/useClock";

export default function App() {
  useClock();
  // Ids repeat between labs (bucket:reports), so everything on screen belongs to one epoch and is dropped with it.
  const epoch = useLab((s) => s.epoch);
  const [selected, setSelected] = useState<{ id: string; epoch: number } | null>(null);
  const select = useCallback((id: string) => setSelected({ id, epoch }), [epoch]);
  const close = useCallback(() => setSelected(null), []);
  return (
    <>
      <LabLayout steps={<StepsPane />} diagram={<Diagram key={epoch} onSelect={select} />} tabs={<ConsoleTabs key={epoch} />} />
      <DetailsSheet resourceId={selected?.epoch === epoch ? selected.id : null} onClose={close} />
    </>
  );
}

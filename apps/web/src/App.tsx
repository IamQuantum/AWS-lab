import { useCallback, useState } from "react";
import { ConsoleTabs } from "@/console/ConsoleTabs";
import { DetailsSheet } from "@/details/DetailsSheet";
import { Diagram } from "@/diagram/Diagram";
import { LabLayout } from "@/layout/LabLayout";

export default function App() {
  const [selected, setSelected] = useState<string | null>(null);
  const close = useCallback(() => setSelected(null), []);
  return (
    <>
      <LabLayout diagram={<Diagram onSelect={setSelected} />} tabs={<ConsoleTabs />} />
      <DetailsSheet resourceId={selected} onClose={close} />
    </>
  );
}

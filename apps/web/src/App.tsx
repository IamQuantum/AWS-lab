import { ConsoleTabs } from "@/console/ConsoleTabs";
import { Diagram } from "@/diagram/Diagram";
import { LabLayout } from "@/layout/LabLayout";

export default function App() {
  // Selecting a node opens the details drawer in Task 9.
  return <LabLayout diagram={<Diagram onSelect={() => {}} />} tabs={<ConsoleTabs />} />;
}

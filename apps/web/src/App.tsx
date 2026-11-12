import { ConsoleTabs } from "@/console/ConsoleTabs";
import { LabLayout } from "@/layout/LabLayout";

export default function App() {
  return (
    <LabLayout
      diagram={<div className="flex h-full items-center justify-center text-text-secondary">Diagram arrives in Task 8</div>}
      tabs={<ConsoleTabs />}
    />
  );
}

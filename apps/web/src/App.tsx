import { LabLayout } from "@/layout/LabLayout";

export default function App() {
  return (
    <LabLayout
      diagram={<div className="flex h-full items-center justify-center text-text-secondary">Diagram arrives in Task 8</div>}
      tabs={<div className="p-3 text-text-secondary">Console arrives in Task 6</div>}
    />
  );
}

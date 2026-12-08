import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { labStore } from "./store/labStore";
import { loadRecords, startSaving } from "./store/saved";

// Saved work loads before the first render, so a late read can never overwrite something just done.
void loadRecords().then((records) => {
  startSaving(labStore, records);
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

import { createContext } from "react";

// Lets a node's button report a selection without putting callbacks into the pure toFlow() data.
export const SelectResource = createContext<(resourceId: string) => void>(() => {});

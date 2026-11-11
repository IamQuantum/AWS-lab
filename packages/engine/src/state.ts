import { SCHEMA_VERSION, type Resource, type ResourceType, type State } from "./types";

export function createState(resources: Resource[] = []): State {
  return {
    resources: Object.fromEntries(resources.map((r) => [r.id, r])),
    clock: 0,
    schemaVersion: SCHEMA_VERSION,
  };
}

export function getResource(state: State, id: string): Resource | undefined {
  return state.resources[id];
}

export function listResources(state: State, type: ResourceType): Resource[] {
  return Object.values(state.resources).filter((r) => r.type === type);
}

export function withResource(state: State, resource: Resource): State {
  return { ...state, resources: { ...state.resources, [resource.id]: resource } };
}

export function withoutResource(state: State, id: string): State {
  const { [id]: _removed, ...rest } = state.resources;
  return { ...state, resources: rest };
}

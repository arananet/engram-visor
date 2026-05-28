export interface FilterState {
  search: string;
  topic: string | null;
  sessionId: string | null;
}

export const EMPTY_FILTER: FilterState = {
  search: "",
  topic: null,
  sessionId: null,
};

export type FilterAction =
  | { type: "set-search"; value: string }
  | { type: "set-topic"; value: string | null }
  | { type: "set-session"; value: string | null }
  | { type: "clear" };

export function filterReducer(
  state: FilterState,
  action: FilterAction,
): FilterState {
  switch (action.type) {
    case "set-search":
      return { ...state, search: action.value };
    case "set-topic":
      return { ...state, topic: action.value };
    case "set-session":
      return { ...state, sessionId: action.value };
    case "clear":
      return { ...EMPTY_FILTER };
    default:
      return state;
  }
}

export function isObservationVisible(
  obs: { topic: string; session_id?: string; title: string; content: string },
  state: FilterState,
  fts5MatchIds?: Set<string> | null,
  obsId?: string,
): boolean {
  if (state.topic && obs.topic !== state.topic) return false;
  if (state.sessionId && obs.session_id !== state.sessionId) return false;
  if (state.search.trim().length > 0) {
    if (fts5MatchIds && obsId !== undefined) {
      if (!fts5MatchIds.has(obsId)) return false;
    } else {
      const q = state.search.toLowerCase();
      const hay = (obs.title + " " + obs.content).toLowerCase();
      if (!hay.includes(q)) return false;
    }
  }
  return true;
}

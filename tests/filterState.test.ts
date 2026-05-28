import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTER,
  filterReducer,
  isObservationVisible,
} from "../src/state/filterState";

describe("filterReducer", () => {
  it("set-search updates only the search field", () => {
    const out = filterReducer(EMPTY_FILTER, {
      type: "set-search",
      value: "hello",
    });
    expect(out.search).toBe("hello");
    expect(out.topic).toBeNull();
    expect(out.sessionId).toBeNull();
  });

  it("set-topic does not clear the search", () => {
    const s1 = filterReducer(EMPTY_FILTER, {
      type: "set-search",
      value: "abc",
    });
    const s2 = filterReducer(s1, { type: "set-topic", value: "alpha" });
    expect(s2.search).toBe("abc");
    expect(s2.topic).toBe("alpha");
  });

  it("set-session does not clear the topic", () => {
    const s1 = filterReducer(EMPTY_FILTER, {
      type: "set-topic",
      value: "alpha",
    });
    const s2 = filterReducer(s1, { type: "set-session", value: "s1" });
    expect(s2.topic).toBe("alpha");
    expect(s2.sessionId).toBe("s1");
  });

  it("clear resets every field", () => {
    const s1 = filterReducer(EMPTY_FILTER, {
      type: "set-search",
      value: "x",
    });
    const s2 = filterReducer(s1, { type: "set-topic", value: "alpha" });
    const s3 = filterReducer(s2, { type: "clear" });
    expect(s3).toEqual(EMPTY_FILTER);
  });
});

describe("isObservationVisible", () => {
  const obs = {
    topic: "alpha",
    session_id: "s1",
    title: "Hello world",
    content: "deep learning notes",
  };

  it("returns true with empty filter", () => {
    expect(isObservationVisible(obs, EMPTY_FILTER)).toBe(true);
  });

  it("filters by topic", () => {
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, topic: "beta" }),
    ).toBe(false);
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, topic: "alpha" }),
    ).toBe(true);
  });

  it("filters by session", () => {
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, sessionId: "s2" }),
    ).toBe(false);
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, sessionId: "s1" }),
    ).toBe(true);
  });

  it("falls back to local substring match when no fts5 set is provided", () => {
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, search: "deep" }),
    ).toBe(true);
    expect(
      isObservationVisible(obs, { ...EMPTY_FILTER, search: "nope" }),
    ).toBe(false);
  });

  it("uses the fts5 match set when provided", () => {
    const matches = new Set(["o1"]);
    expect(
      isObservationVisible(
        obs,
        { ...EMPTY_FILTER, search: "anything" },
        matches,
        "o1",
      ),
    ).toBe(true);
    expect(
      isObservationVisible(
        obs,
        { ...EMPTY_FILTER, search: "anything" },
        matches,
        "o2",
      ),
    ).toBe(false);
  });
});

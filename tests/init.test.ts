import { describe, expect, it } from "vitest";
import { init } from "../src";

describe("init", () => {
  it("returns an empty array when called without a browser document", () => {
    expect(init()).toEqual([]);
  });
});

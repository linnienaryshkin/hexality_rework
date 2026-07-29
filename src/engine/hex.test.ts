import { describe, it, expect } from "vitest";
import {
  hex,
  equals,
  distance,
  neighbors,
  ring,
  range,
  toPixel,
  fromPixel,
  key,
} from "./hex";

describe("equals", () => {
  it("same coords", () => expect(equals(hex(1, 2), hex(1, 2))).toBe(true));
  it("different coords", () => expect(equals(hex(1, 2), hex(2, 1))).toBe(false));
});

describe("distance", () => {
  it("same hex is 0", () => expect(distance(hex(0, 0), hex(0, 0))).toBe(0));
  it("adjacent is 1", () => expect(distance(hex(0, 0), hex(1, 0))).toBe(1));
  it("two steps", () => expect(distance(hex(0, 0), hex(2, 0))).toBe(2));
  it("diagonal", () => expect(distance(hex(0, 0), hex(2, -2))).toBe(2));
});

describe("neighbors", () => {
  it("returns 6 neighbors", () => expect(neighbors(hex(0, 0))).toHaveLength(6));
  it("all are distance 1", () => {
    neighbors(hex(3, -2)).forEach((n) =>
      expect(distance(hex(3, -2), n)).toBe(1)
    );
  });
});

describe("ring", () => {
  it("radius 0 is empty", () => expect(ring(hex(0, 0), 0)).toHaveLength(0));
  it("radius 1 has 6", () => expect(ring(hex(0, 0), 1)).toHaveLength(6));
  it("radius 2 has 12", () => expect(ring(hex(0, 0), 2)).toHaveLength(12));
  it("all at correct distance", () => {
    ring(hex(0, 0), 3).forEach((h) =>
      expect(distance(hex(0, 0), h)).toBe(3)
    );
  });
});

describe("range", () => {
  it("radius 0 is just center", () => expect(range(hex(0, 0), 0)).toHaveLength(1));
  it("radius 1 has 7", () => expect(range(hex(0, 0), 1)).toHaveLength(7));
  it("radius 2 has 19", () => expect(range(hex(0, 0), 2)).toHaveLength(19));
});

describe("pixel round-trip", () => {
  it("converts to pixel and back", () => {
    const size = 40;
    const original = hex(2, -1);
    const { x, y } = toPixel(original, size);
    const result = fromPixel(x, y, size);
    expect(result).toEqual(original);
  });
});

describe("key", () => {
  it("unique per hex", () => {
    expect(key(hex(1, 2))).not.toBe(key(hex(2, 1)));
  });
});

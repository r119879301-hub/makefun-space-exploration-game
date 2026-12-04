// A seeded random source (mulberry32): the same seed builds the same Reach, which is what
// makes the screenshot scenes repeatable. One function, called in the same order every time,
// so a seeded run never surprises the screenshots.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random value between `low` and `high`, from the seeded source. */
export function range(random, low, high) {
  return low + random() * (high - low);
}

/** One of the entries of `list`, picked from the seeded source. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

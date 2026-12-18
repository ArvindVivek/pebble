import { describe, expect, test } from "vitest";
import { COMMON_WORDS, coverWords } from "./common-words";

describe("the word cover", () => {
  test("the list is comfortably over the 1,000 word floor", () => {
    expect(COMMON_WORDS.size).toBeGreaterThanOrEqual(1000);
    for (const w of ["the", "page", "button", "lesson", "start", "home", "dont"]) {
      expect(COMMON_WORDS.has(w), `expected "${w}" to be common`).toBe(true);
    }
  });

  test("unknown words are covered, known words pass through", () => {
    expect(coverWords("Book a chess lesson tonight")).toBe("Book a [covered word] lesson tonight");
    expect(coverWords("Start the lesson")).toBe("Start the lesson");
  });

  test("light stemming keeps plain forms visible", () => {
    expect(coverWords("See all lessons")).toBe("See all lessons");
    expect(coverWords("We are starting now")).toBe("We are starting now");
    expect(coverWords("She booked it")).toBe("She booked it");
  });

  test("contractions survive", () => {
    expect(coverWords("Don't worry about it")).toBe("Don't worry about it");
  });

  test("punctuation and numbers are untouched", () => {
    expect(coverWords("Pay $5 to unlock lesson 3!")).toBe("Pay $5 to [covered word] lesson 3!");
  });

  test("every unknown word in a row is covered; short words pass", () => {
    expect(coverWords("kibitz zeitnot en prise")).toBe("[covered word] [covered word] en [covered word]");
  });
});

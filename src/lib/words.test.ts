import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const folder = "public/locales/";
const languages = readdirSync(folder).filter((file) => file.endsWith(".json"));

describe("the words of the other languages", () => {
  it("are there for 19 of them", () => {
    expect(languages).toHaveLength(19);
  });

  // The page looks up every text it shows. A translation that is an English text as well would be looked up again:
  // the payment is "Rate" in German, and for a while it stood there as "Zins", the interest rate.
  it.each(languages)("%s translates nothing twice", (file) => {
    const words = JSON.parse(readFileSync(folder + file, "utf8")) as Record<string, string>;
    const twice = Object.entries(words).filter(([key, text]) => text !== key && Object.hasOwn(words, text) && words[text] !== text);
    expect(twice).toEqual([]);
  });
});

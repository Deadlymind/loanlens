// LoanLens itself: the loan as a sentence, the mountain, the tools, the files and what stays on the device.
// The figures here were worked out by another road than the app: whole cents, one plain loop, no shared code.
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { calm, overflow, settle, shoot, sizes, watch } from "./site";

const calculator = "/calculator/";
const phone = { viewport: sizes.phone, hasTouch: true, isMobile: true };

// Every test runs on the same day, however late it is started: a loan that is running is worked out from today on.
// Only the date is set back, the clock goes on.
test.beforeEach(({ page }) =>
  page.addInitScript((shift) => {
    const Real = Date;
    window.Date = class extends Real {
      constructor(...when: [number]) {
        super(...(when.length ? when : ([Real.now() + shift] as [number])));
      }
      static now() {
        return Real.now() + shift;
      }
    } as DateConstructor;
  }, Date.parse("2026-12-23T10:00:00Z") - Date.now()),
);

async function begin(page: Page, address = calculator): Promise<string[]> {
  const problems = watch(page);
  await page.goto(address);
  await settle(page);
  return problems;
}
const field = (page: Page, name: string): Locator => page.getByRole("spinbutton", { name, exact: true });
const slider = (page: Page, name: string): Locator => page.getByRole("slider", { name, exact: true });
const answer = (page: Page): Locator => page.locator(".answer");
const tab = (page: Page, name: string): Locator => page.getByRole("tab", { name, exact: true });
/** A sentence, with or without the invisible joiner that keeps a comma or a full stop with the value before it. */
const said = (text: string): RegExp => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+").replace(/(\\\.|[,:;])/g, "\\u2060?$1"));
const place = (page: Page, name: string): Locator => page.getByRole("navigation", { name: "Parts of the calculator" }).getByRole("button", { name, exact: true });
/** A line of a list of names and figures. */
const line = (page: Page, name: string, within = ".tool-panel"): Locator => page.locator(within).locator("dl > div, .fact", { hasText: name }).first();

async function fill(page: Page, name: string, value: string): Promise<void> {
  await field(page, name).fill(value);
  await field(page, name).press("Enter");
}
const saved = (page: Page) => expect(page.getByText("Saved on this device")).toBeVisible();

async function fileFrom(page: Page, act: () => Promise<void>): Promise<{ name: string; bytes: Buffer }> {
  const waiting = page.waitForEvent("download");
  await act();
  const got = await waiting;
  return { name: got.suggestedFilename(), bytes: readFileSync(await got.path()) };
}
const choice = (page: Page, item: string): Locator => page.locator(".menu").getByRole("button", { name: new RegExp(`^${item}`) });
async function download(page: Page, item: string): Promise<{ name: string; bytes: Buffer }> {
  await page.getByRole("button", { name: "Download", exact: true }).click();
  return fileFrom(page, () => choice(page, item).click());
}

test("the example shows its figures, and a change can be taken back and made again", async ({ page }) => {
  const problems = await begin(page);
  await expect(answer(page)).toContainText("1,199.10 a month");
  await expect(answer(page)).toContainText("79,801 less interest");
  await expect(line(page, "Leaves your account")).toContainText("1,399.10");
  await expect(line(page, "Total cost")).toContainText("351,876.18");
  // Nobody has changed anything: nothing is stored, and nothing says so.
  await expect(page.getByText("Saved on this device")).toHaveCount(0);

  await fill(page, "Annual interest rate", "0");
  // Without interest every payment is the 360th part, rounded, and the extras end it sooner.
  await expect(answer(page)).toContainText("555.56 a month");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(answer(page)).toContainText("1,199.10 a month");
  await page.keyboard.press("Control+Shift+Z");
  await expect(answer(page)).toContainText("555.56 a month");
  await page.keyboard.press("Control+Z");
  await expect(answer(page)).toContainText("1,199.10 a month");
  expect(problems).toEqual([]);
});

test("each of the four questions finds its answer", async ({ page }) => {
  const problems = await begin(page);
  await fill(page, "Extra with every payment", "0");
  const ask = (name: string) => page.locator(".form").getByText(name, { exact: true }).click();
  await ask("Amount");
  // The question starts from the answer so far: the same loan, seen from the other side.
  await expect(field(page, "Payment (principal and interest)")).toHaveValue("1,199.10");
  await expect(answer(page)).toContainText("can be borrowed");
  await fill(page, "Payment (principal and interest)", "1000");
  // 1,000 a month at 0.5 % a month over 360 months: 1,000 * (1 - 1.005^-360) / 0.005.
  await expect(answer(page)).toContainText("166,791.61");
  await ask("Time");
  await fill(page, "Loan amount", "200000");
  await fill(page, "Payment (principal and interest)", "1400");
  await expect(answer(page)).toContainText("21 years");
  // The payment does not cover the interest: that is said, and the last mountain stays.
  await field(page, "Payment (principal and interest)").fill("900");
  await expect(page.locator(".answer [role=alert]")).toBeVisible();
  await expect(page.locator(".view-land")).toBeVisible();
  await field(page, "Payment (principal and interest)").fill("1400");
  await ask("Rate %");
  await fill(page, "Payment (principal and interest)", "1199.10");
  await expect(answer(page)).toContainText("6% a year is the rate");
  expect(problems).toEqual([]);
});

test("what cannot be read is said, and never guessed", async ({ page }) => {
  await begin(page);
  await field(page, "Loan amount").fill("twelve");
  await expect(page.locator(".wrong")).toContainText("“twelve” is not a number. 200,000 still counts.");
  await expect(answer(page)).toContainText("1,199.10");
  await field(page, "Annual interest rate").fill("120");
  await expect(page.locator(".wrong")).toContainText("Between 0 and 100");
  // Typed key by key, with thousands and a decimal sign as people write them.
  await field(page, "Loan amount").fill("");
  await field(page, "Loan amount").pressSequentially("300,000.50");
  await expect(field(page, "Loan amount")).toHaveValue("300,000.50");
  await expect(answer(page)).toContainText("1,798.65");
});

test("half a number is waited for, and said when the field is left with it", async ({ page }) => {
  await begin(page);
  const amount = field(page, "Loan amount");
  await amount.fill("1,250,0");
  // Two more digits may follow. Nothing is said yet, and nothing is guessed.
  await expect(page.locator(".wrong")).toHaveCount(0);
  await expect(answer(page)).toContainText("1,199.10");
  await amount.blur();
  await expect(page.locator(".wrong")).toContainText("“1,250,0” is not a number. 200,000 still counts.");
  await expect(amount).toHaveValue("1,250,0");
  await amount.press("End");
  await amount.pressSequentially("00");
  await expect(page.locator(".wrong")).toHaveCount(0);
  // 1,250,000 at 0.5 % a month over 360 months.
  await expect(answer(page)).toContainText("7,494.38");
  await field(page, "Annual interest rate").fill("4.1.2");
  await expect(page.locator(".wrong")).toContainText("“4.1.2” is not a number. 6 still counts.");
});

test("on a loan that is being paid back an extra counts from the next payment", async ({ page }) => {
  const problems = await begin(page);
  await fill(page, "Extra with every payment", "0");
  await fill(page, "Loan amount", "18500");
  await fill(page, "Annual interest rate", "7.9");
  await fill(page, "Term, years", "6");
  await page.getByLabel("Start date").fill("2025-04-15");
  await expect(answer(page)).toContainText("323.46 a month");
  // The walker stands on the payment that comes next, and the figures are about the same one: 14,204.11 is still
  // owed after twenty payments, and 7.9% of that for a month is 93.51.
  await expect(slider(page, "Walk along the loan")).toHaveAttribute("aria-valuetext", /^Jan 2027: /);
  await expect(page.locator(".sums")).toContainText("Payment 21, January 2027");
  await expect(page.locator(".sums")).toContainText("93.51");
  await expect(page.locator(".sums")).toContainText("229.95");
  await tab(page, "Pay extra").click();
  await page.getByLabel("Free of it by").fill("2029-04-15");
  // Twenty payments are made. From the first one on 127.32 would do, but nobody can go back and pay it.
  await expect(page.locator(".aims")).toContainText(said("That takes 233.69 extra with each payment from Jan 15, 2027 on."));
  await expect(page.locator(".aims")).toContainText("1,220.11 less interest");
  await page.getByRole("button", { name: "Pay this extra" }).first().click();
  await expect(field(page, "Extra with every payment")).toHaveValue("233.69");
  await expect(page.getByLabel("Day from which the extra is paid")).toHaveValue("2027-01-15");
  await expect(answer(page)).toContainText(said("Done in April 2029 instead of April 2031, with 1,220 less interest."));
  // It is in the loan already: the same button would change nothing.
  await expect(page.getByRole("button", { name: "Pay this extra" })).toHaveCount(1);
  // Another one begins with the next payment as well, also when it is typed.
  await fill(page, "Extra with every payment", "0");
  await fill(page, "Extra with every payment", "100");
  await expect(page.getByLabel("Day from which the extra is paid")).toHaveValue("2027-01-15");
  await tab(page, "Schedule").click();
  await expect(page.locator(".schedule tr[data-here]")).toContainText("2027");
  await page.getByLabel("Go to year").selectOption("2026");
  const row = (day: string) => page.locator(".schedule tbody tr", { hasText: day });
  await expect(row("Dec 15, 2026")).toContainText("323.46");
  await expect(row("Dec 15, 2026")).not.toContainText("100.00");
  await expect(row("Jan 15, 2027")).toContainText("423.46");
  expect(problems).toEqual([]);
});

/** Whether two things on the page cover a part of each other. */
async function meet(one: Locator, other: Locator): Promise<boolean> {
  const [a, b] = [await one.boundingBox(), await other.boundingBox()];
  if (!a || !b) throw new Error("not on the page");
  return a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;
}
/** The names at the feet of the mountains, two by two, and whether each is on the screen. */
async function namesStandFree(page: Page, count: number): Promise<void> {
  const ends = page.locator(".view-land .end");
  await expect(ends).toHaveCount(count);
  const width = page.viewportSize()?.width ?? 0;
  for (let one = 0; one < count; one++) {
    const box = await ends.nth(one).boundingBox();
    expect(box?.x, `name ${one} on the left`).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0), `name ${one} on the right`).toBeLessThanOrEqual(width);
    for (let other = one + 1; other < count; other++) expect(await meet(ends.nth(one), ends.nth(other)), `names ${one} and ${other}`).toBe(false);
  }
}
const longest = "The mill, the weir and both of the meadows down by the river";

test("the names of several mountains never lie on one another", async ({ page }) => {
  await begin(page);
  await page.getByLabel("Name of this loan").fill(longest);
  await tab(page, "Refinance").click();
  await namesStandFree(page, 2);
  await tab(page, "Compare").click();
  for (const name of ["In 25 years", "At 5%"]) await page.getByRole("button", { name }).click();
  await namesStandFree(page, 3);
  // Every name is cut before its date is.
  await expect(page.locator(".view-land .end span").first()).toBeVisible();
  await slider(page, "Walk along the loan").press("Home");
  for (const covered of [".answer", ".actions"]) expect(await meet(page.locator(".view-land .walker"), page.locator(covered)), covered).toBe(false);
});

/** What leaves the window or its pane at the side. The tabs of the loans and the wide tables may: they scroll. */
const sticksOut = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const name = (one: Element) => `${innerWidth} px: ${one.tagName.toLowerCase()}.${one.classList[0] ?? ""} "${(one.textContent ?? "").trim().slice(0, 30)}"`;
    const out = [...document.querySelectorAll<HTMLElement>("header *, main *, footer *")].filter((one) => {
      const { left, right, width, height } = one.getBoundingClientRect();
      if (width < 2 || height < 2 || (left >= -1 && right <= innerWidth + 1)) return false;
      return !one.closest("svg, .sr-only, .is-room, .loans, .scroller, .wide-table, [popover]:not(:popover-open)");
    });
    const panes = [...document.querySelectorAll<HTMLElement>(".form-pane, .tool-panel")].filter((pane) => pane.scrollWidth > pane.clientWidth + 1);
    return [...out, ...panes].map(name);
  });

test("nothing sticks out at any width between a phone and a laptop", async ({ page }) => {
  test.setTimeout(180_000);
  const look = async (where: string) => {
    const found: string[] = [];
    for (const width of [1240, 1100, 1079, 1000, 961, 959, 900, 861, 859, 768, 721, 719, 600, 481, 414]) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(60);
      found.push(...(await sticksOut(page)));
    }
    expect(found, where).toEqual([]);
    await page.setViewportSize({ width: 1240, height: 800 });
  };
  for (const route of ["/", calculator])
    for (const language of ["en", "de", "ru"]) {
      await begin(page, `${route}?lang=${language}`);
      await calm(page);
      await look(`${route} ${language}`);
    }
  // Larger amounts need more room beside the mountain.
  await begin(page, `${calculator}?lang=en`);
  await fill(page, "Loan amount", "98765432100");
  await expect(page.locator(".view-land .levels")).toContainText("B");
  await look("billions");
});

test("a house in rupiah fits on the home page at every width, up to the last payment", async ({ page }) => {
  test.setTimeout(150_000);
  await begin(page, "/?lang=en");
  await calm(page);
  const look = async (widths: number[], what: string) => {
    const found: string[] = [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 800 });
      await page.waitForTimeout(60);
      found.push(...(await sticksOut(page)));
      found.push(
        ...(await page.evaluate(() => {
          const more = document.documentElement.scrollWidth - document.documentElement.clientWidth;
          // A table that is wider than its column runs under the picture beside it.
          const tables = [...document.querySelectorAll("main section table")].filter((one) => one.getBoundingClientRect().right > (one.parentElement?.getBoundingClientRect().right ?? 0) + 1);
          return [...(more > 0 ? [`${innerWidth} px: ${more} px to push`] : []), ...tables.map((one) => `${innerWidth} px: table in .${one.closest("section")?.classList[0]}`)];
        })),
      );
    }
    expect(found, what).toEqual([]);
  };
  // At 6 % over 360 months.
  for (const [amount, payment] of [
    ["10000000", "59,955.05"],
    ["2000000000", "11,991,010.50"],
    ["98000000000", "587,559,514.65"],
  ]) {
    await fill(page, "Loan", amount);
    await expect(page.locator(".two")).toContainText(payment);
    await look([320, 360, 390, 430, 481, 540, 601, 768, 861, 900, 1000, 1081, 1241], amount);
  }
  await page.setViewportSize({ width: 390, height: 800 });
  // The whole amount stands in its field.
  expect(await field(page, "Loan").evaluate((input) => input.scrollWidth - input.clientWidth)).toBeLessThanOrEqual(1);
  await shoot(page, "home-phone-billions", true);
  await slider(page, "Take out a payment").press("End");
  await look([390, 1280], "the last payment");
  // Paid back after not quite five years: months are written under the ground, the last one close to the edge.
  await fill(page, "Loan", "200000");
  await fill(page, "Interest rate", "100");
  await expect(page.locator(".rising .year").last()).toContainText("2031");
  await look([360, 600, 768, 1280], "months");
});

test("a loan without a name of its own is saved under the one that is shown", async ({ page }) => {
  await begin(page);
  await page.getByRole("button", { name: "Start this loan afresh" }).click();
  const save = async () => {
    await page.getByRole("button", { name: "Saved loans", exact: true }).click();
    const name = await page.getByLabel("Save the loan in front as").inputValue();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.locator(".saved li").first()).toContainText(name);
    await page.getByRole("button", { name: "Close" }).first().click();
    return name;
  };
  expect(await save()).toBe("Loan A");
  await page.getByRole("button", { name: "Start this loan afresh" }).click();
  // The other loan of that name is not replaced.
  expect(await save()).toBe("Loan A (2)");
});

test("the way down can be walked and the flag be moved with the keyboard alone", async ({ page }) => {
  const problems = await begin(page);
  const walk = slider(page, "Walk along the loan");
  await walk.focus();
  await page.keyboard.press("Home");
  await expect(walk).toHaveAttribute("aria-valuetext", /^Jan 2027: 351,876 to go, 151,876 of it interest$/);
  for (let step = 0; step < 3; step++) await page.keyboard.press("ArrowRight");
  await expect(walk).toHaveAttribute("aria-valuetext", /^Apr 2027/);
  // The third payment: 0.5 % of what is owed after two of them.
  await expect(line(page, "Interest")).toContainText("996.00");
  await page.keyboard.press("End");
  await expect(walk).toHaveAttribute("aria-valuetext", "Jan 2048: Nothing left to pay");

  const flag = slider(page, "End of the loan");
  await flag.focus();
  await page.keyboard.press("PageDown");
  await expect(flag).toHaveAttribute("aria-valuetext", /^Jan 2047, 10 years sooner$/);
  // One year sooner, 240 payments: this much extra is the least that does it.
  await expect(field(page, "Extra with every payment")).toHaveValue("233.77");
  await page.keyboard.press("Control+z");
  await expect(field(page, "Extra with every payment")).toHaveValue("200");

  await tab(page, "Figures").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Schedule")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "Schedule")).toBeFocused();
  await page.keyboard.press("End");
  await expect(tab(page, "Compare")).toBeFocused();
  expect(problems).toEqual([]);
});

test("the flag can be dragged", async ({ page }) => {
  await begin(page);
  const flag = slider(page, "End of the loan");
  const box = await flag.boundingBox();
  if (!box) throw new Error("no flag");
  const from = { x: box.x + 6, y: box.y + 20 };
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 60, from.y, { steps: 5 });
  await page.mouse.move(from.x - 160, from.y, { steps: 8 });
  await page.mouse.up();
  await expect(field(page, "Extra with every payment")).not.toHaveValue("200");
  const year = Number(/(\d{4})/.exec((await flag.getAttribute("aria-valuetext")) ?? "")?.[1]);
  expect(year).toBeGreaterThan(2035);
  expect(year).toBeLessThan(2047);
  // The whole way is one step to undo.
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(field(page, "Extra with every payment")).toHaveValue("200");
});

test("the schedule adds up and finds a year", async ({ page }) => {
  await begin(page);
  await tab(page, "Schedule").click();
  const table = page.locator(".schedule table");
  await expect(table.locator("tbody tr").first()).toContainText("2027");
  // Eleven payments of 1,199.10 with 200 extra each.
  await expect(table.locator("tbody tr").first()).toContainText("15,390.10");
  await expect(table.locator("tbody tr").first()).toContainText("195,498.48");
  await expect(table.locator("tfoot")).toContainText("151,876.18");
  await page.getByLabel("Go to year").selectOption("2047");
  await expect(page.getByRole("button", { name: "Jan 1, 2047" })).toBeVisible();
  await expect(table.locator("tr[data-here]")).toContainText("Jan 1, 2047");
  // Whoever walks along the mountain takes the list along.
  await slider(page, "Walk along the loan").press("End");
  await expect(table.locator("tr[data-here]")).toContainText("Jan 1, 2048");
  await expect(table.locator("tr[data-here]")).toBeInViewport();
  await slider(page, "Walk along the loan").press("Home");
  await expect(page.getByRole("button", { name: "Feb 1, 2027" })).toBeInViewport();
  // Digits of one width: the figures of a column stand below each other.
  const widths = await table.evaluate((node) => {
    const probe = document.createElement("span");
    node.querySelector("td")?.append(probe);
    const wide = ["1111111", "0000000", "8888888", "4444444"].map((text) => {
      probe.textContent = text;
      return probe.getBoundingClientRect().width;
    });
    probe.remove();
    return wide;
  });
  expect(Math.max(...widths) - Math.min(...widths), `digits of ${widths.join(", ")} px`).toBeLessThan(0.6);
});

test("aims, higher rates, a switch and what counts are worked out", async ({ page }) => {
  const problems = await begin(page);
  await tab(page, "Pay extra").click();
  await page.getByLabel("Free of it by").fill("2043-01-01");
  await expect(page.locator(".aims")).toContainText("423.78 extra with each payment");
  await expect(page.locator(".aims")).toContainText("120,085.48 less interest");
  await fill(page, "What I can pay", "1400");
  await expect(page.locator(".aims")).toContainText("200.90 of it is extra");
  await expect(page.locator(".aims")).toContainText("80,026.70 less interest");
  await page.getByRole("button", { name: "Pay this extra" }).first().click();
  await expect(field(page, "Extra with every payment")).toHaveValue("423.78");
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();

  await tab(page, "If rates rise").click();
  await expect(page.locator(".rates tbody tr")).toHaveCount(4);
  await expect(page.locator(".rates tbody tr").nth(1)).toContainText("7%");
  await page.getByLabel("What stays the same").selectOption("payment");
  await expect(page.locator(".rates tbody tr").nth(1)).toContainText("Nothing");

  await tab(page, "Refinance").click();
  await fill(page, "What the switch costs", "3000");
  await expect(page.locator(".verdict")).toContainText("The switch has paid for itself after");
  await fill(page, "Rate of the new loan", "9");
  await expect(page.locator(".verdict")).toContainText("The switch never pays for itself.");
  await page.getByRole("button", { name: "Put the new loan beside this one" }).click();
  await expect(page.getByRole("group", { name: "Loans on the desk" }).getByRole("button", { pressed: false }).first()).toBeVisible();

  await tab(page, "What counts").click();
  // One step of each, worked out one by one: the extra payment counts most here, the rate comes next.
  await expect(page.locator(".counts li").first()).toContainText("Extra payment");
  await expect(page.locator(".counts li").first()).toContainText("+30,662");
  await expect(page.locator(".counts li").first()).toContainText("−21,305");
  await expect(page.locator(".counts li").nth(1)).toContainText("Interest rate");
  await expect(page.locator(".counts li").nth(1)).toContainText("−26,524");
  await expect(page.locator(".counts li").nth(1)).toContainText("+26,129");
  expect(problems).toEqual([]);
});

test("nobody walks behind the answer, however long it is", async ({ page }) => {
  await begin(page);
  await page.locator("summary", { hasText: "How it is repaid" }).click();
  await page.locator(".choice label", { hasText: "Interest only at first" }).click();
  await expect(answer(page)).toContainText("the payment is");
  const walk = page.getByRole("slider", { name: "Walk along the loan" });
  for (const [width, height] of [[1440, 900], [1280, 720], [1100, 900], [1000, 720]]) {
    await page.setViewportSize({ width, height });
    const steps = Number(await walk.getAttribute("max"));
    for (let tenth = 0; tenth <= 10; tenth++) {
      await walk.fill(String(Math.round((steps * tenth) / 10)));
      const [words, walker] = [await page.locator(".answer-more").boundingBox(), await page.locator(".view .walker").boundingBox()];
      if (!words || !walker) throw new Error("There is no answer or nobody on the way.");
      const beside = walker.x + walker.width <= words.x;
      expect(beside ? 0 : words.y + words.height - walker.y, `the walker below the answer at ${width} x ${height}, ${tenth * 10}% of the way`).toBeLessThanOrEqual(1);
    }
  }
});

test("a rate that changes is in the answer, in the figures and beside another loan, and can rise once more", async ({ page }) => {
  const problems = await begin(page);
  await fill(page, "Extra with every payment", "0");
  await page.locator("summary", { hasText: "Rate changes" }).click();
  await page.getByRole("button", { name: "Add a rate change" }).click();
  await page.locator(".dated li").first().getByLabel("Date").fill("2030-01-01");
  await fill(page, "New rate", "7");
  // 200,000 at 6% from January 2027 on and at 7% from 2030 on, over 30 years.
  await expect(answer(page)).toContainText("1,199.10 a month");
  await expect(answer(page)).toContainText(said("From February 2030 on the payment is 1,321.76."));
  await expect(answer(page)).toContainText(said("The interest alone comes to 271,419."));
  await expect(page.getByRole("region", { name: "What each rate change does" })).toContainText("1,321.76");

  // One point more from 2032 on, with the payment kept: the one of 2030, not the one from before.
  await tab(page, "If rates rise").click();
  await page.getByLabel("Day on which the rate goes up").fill("2032-01-01");
  await page.getByLabel("What stays the same").selectOption("payment");
  const higher = page.locator(".rates tbody tr");
  for (const text of ["8%", "1,321.76", "Nothing", "Jan 2068", "174,196.26"]) await expect(higher.nth(1)).toContainText(text);
  await expect(higher.nth(3)).toContainText("Never");
  await page.getByLabel("What stays the same").selectOption("end");
  for (const text of ["8%", "1,443.39", "121.63", "Jan 2057", "36,486.86"]) await expect(higher.nth(1)).toContainText(text);

  await tab(page, "Compare").click();
  await page.getByRole("button", { name: "In 25 years" }).click();
  const row = (name: string) => page.locator(".compare tbody tr", { hasText: name });
  await expect(row("First payment")).toContainText("1,199.10 a month");
  await expect(row("Highest payment")).toContainText("1,321.76");
  expect(problems).toEqual([]);
});

test("loans side by side, saved under a name and brought back", async ({ page }) => {
  const problems = await begin(page);
  await tab(page, "Compare").click();
  await page.getByRole("button", { name: "In 25 years" }).click();
  const table = page.locator(".compare table");
  await expect(table.locator("thead th")).toHaveCount(2);
  await expect(table.getByRole("row", { name: /^Term/ })).toContainText("25 years");
  // 200,000 at 6 % over 300 months.
  await expect(table.getByRole("row", { name: /^Payment/ })).toContainText("1,288.60");
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await page.getByLabel("Save the loan in front as").fill("The shorter way");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".saved li")).toHaveCount(1);
  await page.getByRole("button", { name: "Close" }).first().click();
  await page.getByRole("button", { name: /^Remove / }).first().click();
  await expect(page.getByRole("group", { name: "Loans on the desk" }).getByRole("button", { pressed: true })).toHaveText("The old lighthouse");
  await fill(page, "Extra with every payment", "0");
  await tab(page, "Figures").click();
  await page.reload();
  await settle(page);
  await expect(field(page, "Extra with every payment")).toHaveValue("0");
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await page.getByRole("button", { name: "Compare The shorter way" }).click();
  await expect(tab(page, "Compare")).toHaveAttribute("aria-selected", "true");
  await expect(table.locator("thead th")).toHaveCount(2);
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await page.getByRole("button", { name: "Delete The shorter way" }).click();
  await expect(page.locator(".saved li")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo", exact: true }).last().click();
  await expect(page.locator(".saved li")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("a double click adds or deletes one thing, and Undo takes back what its message names", async ({ page }) => {
  const problems = await begin(page);
  const undo = page.getByRole("button", { name: "Undo", exact: true }).last();
  await page.getByText("More extra payments", { exact: true }).click();
  const sums = page.locator(".dated li");
  const add = page.getByRole("button", { name: "Add a one-off sum" });
  await add.dblclick();
  await expect(sums).toHaveCount(1);
  await add.click();
  await add.click();
  await expect(sums).toHaveCount(3);
  const next = await sums.nth(1).getByLabel("Date").inputValue();
  // The next line moves up under the pointer, and the second half of the double click leaves it alone.
  await sums.first().getByRole("button", { name: "Remove" }).dblclick();
  await expect(sums).toHaveCount(2);
  await expect(sums.first().getByLabel("Date")).toHaveValue(next);
  await undo.click();
  await expect(sums).toHaveCount(3);

  // Two loans, one right after the other, are two steps.
  await tab(page, "Compare").click();
  const heads = page.locator(".compare table thead th");
  await page.getByRole("button", { name: "In 25 years" }).dblclick();
  await expect(heads).toHaveCount(2);
  await page.getByRole("button", { name: "With equal repayments" }).click();
  await expect(heads).toHaveCount(3);
  await undo.click();
  await expect(heads).toHaveCount(2);
  expect(problems).toEqual([]);
});

test("the files hold the loan", async ({ page }) => {
  const problems = await begin(page);
  await page.getByLabel("Name of this loan").fill("Lamp & lens");
  const excel = await download(page, "Excel");
  expect(excel.name).toMatch(/^Lamp.*\.xlsx$/);
  const parts = unzipSync(new Uint8Array(excel.bytes));
  const sheets = Object.keys(parts).filter((name) => name.startsWith("xl/worksheets/sheet"));
  expect(sheets.length).toBeGreaterThanOrEqual(3);
  const cells = sheets.map((name) => strFromU8(parts[name])).join("");
  expect(cells).toContain("Lamp &amp; lens");
  for (const figure of ["1199.1", "151876.18", "1000"]) expect(cells, figure).toContain(`<v>${figure}</v>`);

  const csv = await download(page, "CSV");
  const text = csv.bytes.toString("utf8");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  const rows = text.trim().split(/\r?\n/);
  // The head, 252 payments and the sums: 149,800.00 repaid and 151,876.18 interest are 301,676.18, and 50,200.00 is extra.
  expect(rows).toHaveLength(254);
  expect(rows[1]).toMatch(/^1,2027-02-01,/);
  expect(rows[1]).toContain("1000.00");
  expect(rows[252]).toMatch(/^252,2048-01-01,/);
  expect(rows[253]).toBe("Total,,,301676.18,149800.00,151876.18,50200.00,0.00,0.00,0.00,0.00,351876.18,");

  await page.getByRole("button", { name: "Download", exact: true }).click();
  await choice(page, "Payment dates").click();
  await page.getByLabel("From", { exact: true }).fill("2047-12-01");
  const dates = await fileFrom(page, () => page.getByRole("button", { name: "Download the calendar file" }).click());
  const calendar = dates.bytes.toString("utf8");
  expect(dates.name).toMatch(/\.ics$/);
  expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(calendar).toContain("DTSTART;VALUE=DATE:20480101");
  expect(calendar).toContain("702.08");
  expect(problems).toEqual([]);
});

test("the report for paper has every payment", async ({ page }) => {
  await begin(page);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  const paper = page.locator(".report");
  await expect(paper).toBeVisible();
  await expect(paper.locator("table").last().locator("tbody tr")).toHaveCount(252);
  await expect(paper.locator("table").last().locator("tbody tr").last()).toContainText("702.08");
  await expect(page.locator(".places")).toBeHidden();
  await shoot(page, "paper", true);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(paper).toHaveCount(0);
});

test("work stays on the device, and a link carries it", async ({ page, context }) => {
  const problems = await begin(page);
  await fill(page, "Loan amount", "265000");
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await tab(page, "Schedule").click();
  await saved(page);
  await page.reload();
  await settle(page);
  await expect(field(page, "Loan amount")).toHaveValue("265,000");
  await expect(tab(page, "Schedule")).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const link = await page.getByLabel("Link", { exact: true }).inputValue();
  expect(link).toContain("/calculator/?look=new#s=");

  // Somebody else opens it: the loan is there, and the address no longer shows it.
  const other = await context.newPage();
  await other.addInitScript(() => sessionStorage.setItem("seen", "1"));
  await other.goto(link);
  await settle(other);
  await expect(field(other, "Loan amount")).toHaveValue("265,000");
  await expect(other).toHaveURL((address) => address.hash === "");
  await other.close();
  expect(problems).toEqual([]);
});

/** Exactly what the classic design writes, taken from its own code: its loans have no letter and no start for the extras. */
const loan = (change: Record<string, unknown>) => ({ id: "a1", name: "Scenario A", solve: "payment", amountMode: "loan", amount: 200000, price: 250000, downMode: "percent", down: 20, rate: 6, termYears: 30, termMonths: 0, startDate: "2026-12-22", frequency: "monthly", compounding: "same", type: "standard", ioYears: 5, ioMonths: 0, targetPayment: 1500, upfrontFee: 0, financeFee: false, periodFee: 0, taxYear: 0, insuranceYear: 0, otherMonth: 0, extraPeriod: 0, extraAnnual: 0, extraAnnualMonth: 1, lumps: [], rateChanges: [], ...change });
const classic = (scenarios: unknown[], savedLoans: unknown[] = []) => ({
  "loanlens:session:v1": JSON.stringify({ scenarios, active: 0, currency: "EUR", locale: "de-DE" }),
  "loanlens:automatic-names:v1": JSON.stringify(scenarios.map(() => null)),
  "loanlens:saved:v1": JSON.stringify(savedLoans),
  "loanlens:match-browser-format": "false",
});
const store = (page: Page, items: Record<string, string>) => page.evaluate((all) => Object.entries(all).forEach(([name, value]) => localStorage.setItem(name, value)), items);
const kept = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([name]) => name.startsWith("loanlens:"))));

test("loans of the classic design open here and stay there as they were", async ({ page }) => {
  const problems = watch(page);
  await page.goto("/faq/");
  const there = classic([loan({ name: "The barn", amount: 90000, rate: 4.35 })], [{ id: "s1", name: "The boat", savedAt: "2026-11-02T10:00:00.000Z", currency: "SEK", scenario: loan({ name: "The boat", amount: 18000, rate: 7.5, termYears: 6 }) }]);
  await store(page, there);
  await page.goto(calculator);
  await settle(page);
  await expect(page.getByLabel("Name of this loan")).toHaveValue("The barn");
  await expect(field(page, "Loan amount")).toHaveValue("90.000");
  // 90,000 at 4.35 % over 360 months, in euros and with a comma.
  await expect(answer(page)).toContainText("448,03 €");
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await expect(page.locator(".saved li")).toContainText(["The boat"]);
  await page.getByRole("button", { name: "Close" }).first().click();
  await saved(page);
  expect(await kept(page)).toEqual(there);

  // Changed there later: a message offers it, and one step goes back to what was here.
  await fill(page, "Loan amount", "80000");
  await saved(page);
  await store(page, classic([loan({ name: "The barn", amount: 95000, rate: 4.35 })]));
  await page.reload();
  await settle(page);
  await expect(field(page, "Loan amount")).toHaveValue("80.000");
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(field(page, "Loan amount")).toHaveValue("95.000");
  await page.keyboard.press("Control+z");
  await expect(field(page, "Loan amount")).toHaveValue("80.000");
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await expect(page.locator(".saved li")).toHaveCount(1);
  expect(problems).toEqual([]);
});

test("a link made in the classic design opens", async ({ page }) => {
  const problems = await begin(page, `${calculator}?s=eyJ2IjoxLCJjIjoiRVVSIiwibCI6ImF1dG8iLCJzIjpbeyJuYW1lIjoiRml4ZWQiLCJhbW91bnQiOjI2MDAwMCwicmF0ZSI6NS4yNSwidGVybVllYXJzIjoyNX1dfQ&labels=0&lang=en`);
  await expect(field(page, "Loan amount")).toHaveValue("260,000");
  await expect(answer(page)).toContainText("€1,558.04");
  await expect(page).toHaveURL((address) => !address.searchParams.has("s"));
  expect(problems).toEqual([]);
});

test("cutting a link short says so and changes nothing", async ({ page }) => {
  await begin(page, `${calculator}#s=eyJ2IjoxLCJj`);
  await expect(page.getByText("This link cannot be read. A part of it may be missing.")).toBeVisible();
  await expect(answer(page)).toContainText("1,199.10");
});

test.describe("on a phone", () => {
  test.use(phone);

  test("the tables show what was asked, and the walker leaves the answer alone", async ({ page }) => {
    await begin(page);
    await page.getByLabel("Name of this loan").fill(longest);
    await slider(page, "Walk along the loan").press("Home");
    expect(await meet(page.locator(".view-land .walker"), page.locator(".answer"))).toBe(false);
    const fits = async (table: string) => expect(await page.locator(table).evaluate((box) => box.scrollWidth - box.clientWidth), table).toBeLessThanOrEqual(1);
    await place(page, "What if").tap();
    await expect(page.locator(".rates tbody tr").nth(1)).toContainText("7%");
    await fits(".rates .wide-table");
    await tab(page, "Refinance").tap();
    await namesStandFree(page, 2);
    await fits(".swap-out .wide-table");
    await place(page, "Compare").tap();
    await page.getByRole("button", { name: "In 25 years" }).tap();
    await namesStandFree(page, 2);
    await fits(".compare .wide-table");
    await place(page, "Figures").tap();
    await tab(page, "Schedule").tap();
    // Year, what is still owed, interest and repaid stand side by side. The rest can be pushed in, and the year stays.
    const table = page.locator(".schedule .scroller");
    for (const name of ["Year", "Still owed", "Interest", "Repaid"]) await expect(table.getByRole("columnheader", { name, exact: true })).toBeInViewport({ ratio: 0.98 });
    await expect(table).toHaveAttribute("data-more", "");
    await table.evaluate((box) => box.scrollTo({ left: box.scrollWidth }));
    await expect(table.getByRole("columnheader", { name: "Interest so far" })).toBeInViewport({ ratio: 0.98 });
    await expect(table.getByRole("columnheader", { name: "Year", exact: true })).toBeInViewport({ ratio: 0.98 });
    await expect(table).not.toHaveAttribute("data-more", "");
    expect(await overflow(page)).toEqual([]);
  });

  test("the sign at the end leaves the walker free, however short the way gets", async ({ page }) => {
    const [sign, walker] = [page.locator(".finish-words").first(), page.locator(".walker-body").first()];
    for (const [route, name] of [
      ["/", "A little extra each month"],
      [calculator, "Extra with every payment"],
    ]) {
      await page.goto(route);
      await settle(page);
      for (const [extra, end] of [
        ["120", "Oct 2050"],
        ["360", "Mar 2044"],
        ["600", "Aug 2040"],
        ["900", "Nov 2037"],
      ]) {
        await fill(page, name, extra);
        await expect(sign).toContainText(end);
        expect(await meet(walker, sign), `${route} with ${extra} more`).toBe(false);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
      }
    }
  });

  test("the walker does not stand on the word beside him when the page opens", async ({ page }) => {
    const word = page.locator(".hero .of-interest span");
    // The longest ones among those written in the typeface of the page. Other letters are as wide as the device has them.
    for (const language of ["en", "es", "pl"]) {
      await begin(page, `/?lang=${language}`);
      await calm(page);
      for (const width of [390, 360]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(word, `${language} at ${width} px`).toBeVisible();
        expect(await meet(page.locator(".hero .walker"), word), `${language} at ${width} px`).toBe(false);
      }
    }
  });

  test("billions stay inside the smallest phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await begin(page);
    await fill(page, "Loan amount", "98765432100");
    await fill(page, "Annual interest rate", "11.25");
    await fill(page, "Extra with every payment", "0");
    // 98,765,432,100 at 11.25 % over 360 months.
    await expect(answer(page)).toContainText("959,270,505.63 a month");
    for (const part of [".view-land .plot", ".view-land .finish-words", ".view-land .readout:not(.is-room)", ".answer-head b"]) {
      const box = await page.locator(part).boundingBox();
      expect(box?.x, part).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0), part).toBeLessThanOrEqual(320);
    }
    // Two lines where one is not enough, and all of it on its dark ground.
    expect(await page.locator(".view-land").evaluate((land) => land.scrollHeight - land.clientHeight)).toBeLessThanOrEqual(1);
    await shoot(page, "desk-tiny-billions");
  });

  for (const language of ["en", "de", "ru", "ar"])
    test(`nothing is wider than the smallest phone, ${language}`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      for (const route of ["/", calculator]) {
        await begin(page, `${route}?lang=${language}`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), route).toBe(0);
      }
      const places = page.locator(".places button");
      for (let one = 0; one < 5; one++) {
        await places.nth(one).tap();
        await page.waitForTimeout(150);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `place ${one}`).toBe(0);
      }
      if (language !== "ar") await shoot(page, `desk-tiny-${language}`);
    });

  test("the loan is changed, tried out, saved and found again", async ({ page }) => {
    const problems = await begin(page);
    await expect(answer(page)).toContainText("1,199.10 a month");
    await expect(page.locator(".tool-panel")).toBeHidden();
    await fill(page, "Loan amount", "150000");
    // 150,000 at 6 % over 360 months.
    await expect(answer(page)).toContainText("899.33 a month");
    await place(page, "Extra").tap();
    await expect(page.locator(".form")).toBeHidden();
    await expect(page.locator(".aims")).toBeVisible();
    await place(page, "Figures").tap();
    await tab(page, "Schedule").tap();
    await expect(page.locator(".schedule table")).toBeVisible();
    await place(page, "What if").tap();
    await expect(page.locator(".rates")).toBeVisible();
    await expect(tab(page, "Compare")).toBeHidden();
    await place(page, "Compare").tap();
    await expect(page.locator(".compare")).toBeVisible();
    expect(await overflow(page)).toEqual([]);
    await place(page, "Loan").tap();
    await saved(page);
    await page.reload();
    await settle(page);
    await expect(field(page, "Loan amount")).toHaveValue("150,000");
    const csv = await download(page, "CSV");
    expect(csv.bytes.toString("utf8")).toContain("750.00");
    expect(problems).toEqual([]);
  });

  test("the slope of the extra payment follows the finger", async ({ page }) => {
    await begin(page);
    const wedge = page.locator(".form .wedge input");
    await wedge.focus();
    const box = await wedge.boundingBox();
    if (!box) throw new Error("no slope");
    await page.touchscreen.tap(box.x + box.width * 0.75, box.y + box.height / 2);
    await expect(field(page, "Extra with every payment")).not.toHaveValue("200");
    await expect(answer(page)).toContainText("less interest");
  });
});

/* Pictures of every tool, for people to look at. */
const views = { Loan: "", Schedule: "Figures", "Pay extra": "Extra", "If rates rise": "What if", Refinance: "What if", "What counts": "What if", Compare: "Compare" } as const;
for (const [size, theme] of [["desktop", "light"], ["desktop", "dark"], ["tablet", "light"], ["phone", "light"], ["phone", "dark"]] as const)
  test(`every tool as it looks, ${size}, ${theme}`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ viewport: sizes[size], colorScheme: theme, hasTouch: size !== "desktop", isMobile: size !== "desktop" });
    const page = await context.newPage();
    await page.goto(calculator);
    await settle(page);
    for (const [name, where] of Object.entries(views)) {
      const small = await page.locator(".places").isVisible();
      if (small && where) await place(page, where).click();
      if (name !== "Loan" && (await tab(page, name).isVisible())) await tab(page, name).click();
      if (name === "Compare") {
        await page.getByRole("button", { name: "In 25 years" }).click();
        await page.waitForTimeout(500);
      }
      await page.waitForTimeout(350);
      await shoot(page, `desk-${size}-${theme}-${name.toLowerCase().replaceAll(" ", "-")}`);
      if (small) await shoot(page, `desk-${size}-${theme}-${name.toLowerCase().replaceAll(" ", "-")}-full`, true);
    }
    if (theme === "light") {
      for (const name of ["Saved loans", "Share"]) {
        await page.getByRole("button", { name, exact: true }).click();
        await page.waitForTimeout(350);
        await shoot(page, `desk-${size}-${name.toLowerCase().replaceAll(" ", "-")}`);
        await page.keyboard.press("Escape");
      }
      await page.getByRole("button", { name: "Download", exact: true }).click();
      await page.waitForTimeout(350);
      await shoot(page, `desk-${size}-download`);
    }
    await context.close();
  });

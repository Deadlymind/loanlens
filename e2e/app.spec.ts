// LoanLens itself: the loan as a sentence, the mountain, the tools, the files and what stays on the device.
// The figures here were worked out by another road than the app: whole cents, one plain loop, no shared code.
import { readFileSync } from "node:fs";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { overflow, settle, shoot, sizes, watch } from "./site";

const calculator = "/calculator/";
const phone = { viewport: sizes.phone, hasTouch: true, isMobile: true };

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
  await ask("Rate");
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

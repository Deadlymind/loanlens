// Loans that people have in one design and look for in the other. Runs with both designs behind the real web server.
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { listen, open, press, shows, stored } from "./both/steps";

const calculator = "/calculator/";

/** Everything the classic design has stored, letter by letter. */
const store = async (page: Page) => Object.fromEntries(Object.entries(await stored(page)).filter(([name]) => name.startsWith("local loanlens:")));

/* The classic design, with real typing and clicks. */
const there = (page: Page, name: string): Locator => page.getByRole("textbox", { name, exact: true });
/** Its fields write their number anew when the focus arrives. Whoever types in the same moment writes behind the old one. */
async function typeThere(page: Page, name: string, text: string): Promise<void> {
  await there(page, name).click();
  await there(page, name).fill(text);
  await expect(there(page, name)).toHaveValue(text);
}
async function saveThere(page: Page, name: string, amount: string): Promise<void> {
  await open(page, calculator, "classic");
  await typeThere(page, "Loan amount", amount);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name" }).fill(name);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await store(page))["local loanlens:saved:v1"]).toContain(name);
}

/* The new design. */
const here = (page: Page, name: string): Locator => page.getByRole("spinbutton", { name, exact: true });
const list = (page: Page): Locator => page.locator(".saved li");
async function openList(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Saved loans", exact: true }).click();
  await expect(page.getByLabel("Save the loan in front as")).toBeVisible();
}

test("loans saved in the classic design are there in the new one, and stay in both", async ({ page }) => {
  const faults = listen(page);
  await saveThere(page, "Canal house", "250000");
  const before = await store(page);
  expect(Object.keys(before).length).toBeGreaterThan(2);

  await open(page, calculator, "new");
  // What was open there is open here, and 250,000 at 6 % over 360 months is 1,498.88 a month.
  await expect(here(page, "Loan amount")).toHaveValue("250,000");
  await expect(page.locator(".answer")).toContainText("1,498.88 a month");
  await openList(page);
  await expect(list(page)).toHaveCount(1);
  await expect(list(page)).toContainText("Canal house");
  await page.getByLabel("Save the loan in front as").fill("Windmill");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(list(page)).toHaveCount(2);
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await openList(page);
  for (const name of ["Canal house", "Windmill"]) await expect(list(page).filter({ hasText: name })).toHaveCount(1);
  // The classic design keeps its own loans, letter by letter.
  expect(await store(page)).toEqual(before);

  // Later one more there: it arrives here, and nothing comes twice. The loan on the desk has a name of its own
  // by now, so it stays in front, and the one that was changed there is offered.
  await saveThere(page, "Boat shed", "40000");
  await open(page, calculator, "new");
  await expect(here(page, "Loan amount")).toHaveValue("250,000");
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(here(page, "Loan amount")).toHaveValue("40,000");
  await openList(page);
  await expect(list(page)).toHaveCount(3);
  for (const name of ["Canal house", "Windmill", "Boat shed"]) await expect(list(page).filter({ hasText: name })).toHaveCount(1);

  // Deleted here, it stays away here and stays there.
  await page.getByRole("button", { name: "Delete Canal house" }).click();
  await expect(list(page)).toHaveCount(2);
  await expect.poll(async () => JSON.stringify(await stored(page)).split("Canal house").length).toBeLessThan(4);
  await page.reload();
  await openList(page);
  await expect(list(page)).toHaveCount(2);
  expect((await store(page))["local loanlens:saved:v1"]).toContain("Canal house");
  expect(faults).toEqual([]);
});

test("the button carries the open loan over, and a later change is offered, not forced", async ({ page }) => {
  const faults = listen(page);
  await open(page, calculator, "classic");
  await typeThere(page, "Loan amount", "250000");
  await press(page, "classic");
  await expect(here(page, "Loan amount")).toHaveValue("250,000");
  await here(page, "Loan amount").fill("260000");
  await here(page, "Loan amount").press("Enter");
  await expect(page.getByText("Saved on this device")).toBeVisible();
  await press(page, "new");
  // Nothing of this went back into the classic design.
  await expect(there(page, "Loan amount")).toHaveValue("250,000");

  await typeThere(page, "Loan amount", "270000");
  await press(page, "classic");
  await expect(here(page, "Loan amount")).toHaveValue("260,000");
  await page.getByRole("button", { name: "Open that version" }).click();
  await expect(here(page, "Loan amount")).toHaveValue("270,000");
  await page.getByRole("button", { name: "Undo", exact: true }).first().click();
  await expect(here(page, "Loan amount")).toHaveValue("260,000");
  await press(page, "new");
  await expect(there(page, "Loan amount")).toHaveValue("270,000");
  expect(faults).toEqual([]);
});

/** Opens a link as somebody who was never here before. */
async function asStranger(browser: Browser, link: string, look: (page: Page) => Promise<void>): Promise<void> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", locale: "en-US" });
  const page = await context.newPage();
  await page.goto(link);
  await look(page);
  await context.close();
}

test("a link opens in the design it was made in, with its loan", async ({ page, browser }) => {
  await open(page, calculator, "classic");
  await typeThere(page, "Loan amount", "123456");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const classic = await page.getByRole("dialog").getByLabel("Link", { exact: true }).inputValue();
  await asStranger(browser, classic, async (other) => {
    await shows(other, "classic");
    await expect(there(other, "Loan amount")).toHaveValue("123,456");
  });
  // The new design reads it as well, for people who have chosen that.
  await asStranger(browser, `${classic}&look=new`, async (other) => {
    await shows(other, "new");
    await expect(here(other, "Loan amount")).toHaveValue("123,456");
  });

  await open(page, calculator, "new");
  await here(page, "Loan amount").fill("98765");
  await here(page, "Loan amount").press("Enter");
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const link = await page.getByRole("dialog").getByLabel("Link", { exact: true }).inputValue();
  await asStranger(browser, link, async (other) => {
    await shows(other, "new");
    await expect(here(other, "Loan amount")).toHaveValue("98,765");
  });
});

test("the classic design finds the amount that a payment repays, to the cent", async ({ page }) => {
  const faults = listen(page);
  await open(page, calculator, "classic");
  await page.getByRole("radiogroup", { name: "Solve for" }).getByRole("radio", { name: "Amount", exact: true }).click();
  for (const [name, text] of [["Payment (principal and interest)", "1000"], ["Annual interest rate", "6"], ["Term, years", "30"], ["Term, extra months", "0"]]) await typeThere(page, name, text);
  // 1,000.00 ÷ 0.0059955. Because payments are rounded, 83 cents more seemed to fit, too.
  await expect(page.getByTestId("solved")).toContainText("166,791.61");
  expect(faults).toEqual([]);
});

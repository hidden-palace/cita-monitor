import fs from "node:fs/promises";

const mockCounts = new Map();

export async function checkIcpSpainAvailability(applicant, config) {
  const mode = config.checker?.mode || "mock";

  if (mode === "mock") {
    return mockCheck(applicant);
  }

  if (mode !== "playwright") {
    return {
      status: "error",
      message: `Unsupported checker mode: ${mode}`
    };
  }

  return runPlaywrightCheck(applicant, config);
}

async function mockCheck(applicant) {
  const count = (mockCounts.get(applicant.id) || 0) + 1;
  mockCounts.set(applicant.id, count);

  return {
    status: "closed",
    message: "Demo mode: appointments are treated as closed. Configure Playwright mode for real checks.",
    checkedAt: new Date().toISOString(),
    rawTextSnippet: "Demo result only."
  };
}

async function runPlaywrightCheck(applicant, config) {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    return {
      status: "error",
      message: "Playwright is not installed. Run: npm install playwright"
    };
  }

  const checker = config.checker || {};
  const launchOptions = {
    headless: checker.headless !== false,
    slowMo: Number(checker.slowMoMs || 0)
  };
  if (checker.browserChannel) launchOptions.channel = checker.browserChannel;
  if (checker.executablePath) launchOptions.executablePath = checker.executablePath;

  const browser = await chromium.launch(launchOptions);

  let page;
  try {
    const context = await browser.newContext({
      locale: "es-ES",
      timezoneId: "Europe/Madrid",
      viewport: { width: 1366, height: 900 }
    });
    page = await context.newPage();
    page.setDefaultTimeout(Number(checker.timeoutMs || 45000));

    await page.goto(config.targetUrl, { waitUntil: "domcontentloaded" });
    await runConfiguredSteps(page, checker.steps || [], applicant);

    const pageText = await getPageText(page);
    const classification = classifyText(pageText, checker);

    return {
      ...classification,
      checkedAt: new Date().toISOString(),
      rawTextSnippet: normalize(pageText).slice(0, 1200)
    };
  } catch (error) {
    const pageText = page ? await getPageText(page) : "";
    const classification = classifyText(pageText, checker);

    if (classification.status !== "unknown") {
      return {
        ...classification,
        checkedAt: new Date().toISOString(),
        rawTextSnippet: normalize(pageText).slice(0, 1200)
      };
    }

    return {
      status: "error",
      message: error.message,
      checkedAt: new Date().toISOString(),
      rawTextSnippet: normalize(pageText).slice(0, 1200)
    };
  } finally {
    await browser.close();
  }
}

async function runConfiguredSteps(page, steps, applicant) {
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];

    try {
      await runConfiguredStep(page, step, applicant);
    } catch (error) {
      throw new Error(`Step ${index + 1} (${step?.type || "invalid"}) failed: ${error.message}`);
    }
  }
}

async function runConfiguredStep(page, step, applicant) {
    if (!step || step.type === "note") return;

    if (step.type === "click") {
      await page.locator(step.selector).first().click();
      return;
    }

    if (step.type === "clickText") {
      await page.getByText(renderTemplate(step.text, applicant), { exact: Boolean(step.exact) }).first().click();
      return;
    }

    if (step.type === "clickButton") {
      await clickButton(page, step, applicant);
      return;
    }

    if (step.type === "clickNearText") {
      await clickNearText(page, step, applicant);
      return;
    }

    if (step.type === "fill") {
      await page.locator(step.selector).first().fill(renderTemplate(step.value || "", applicant));
      return;
    }

    if (step.type === "fillField") {
      const locator = await findField(page, step, applicant, "input");
      await locator.fill(renderTemplate(step.value || "", applicant));
      return;
    }

    if (step.type === "select") {
      await page.locator(step.selector).first().selectOption(renderTemplate(step.value || "", applicant));
      return;
    }

    if (step.type === "selectByText") {
      await selectByText(page, step, applicant);
      return;
    }

    if (step.type === "selectFirstAvailable") {
      await selectFirstAvailable(page, step);
      return;
    }

    if (step.type === "upload") {
      const filePath = renderTemplate(step.path || applicant.documentPath || "", applicant);
      await fs.access(filePath);
      await page.locator(step.selector || "input[type='file']").first().setInputFiles(filePath);
      return;
    }

    if (step.type === "waitForText") {
      await page.getByText(renderTemplate(step.text, applicant), { exact: Boolean(step.exact) }).first().waitFor();
      return;
    }

    if (step.type === "waitForSelector") {
      await page.locator(step.selector).first().waitFor();
      return;
    }

    if (step.type === "waitForLoadState") {
      await page.waitForLoadState(step.state || "networkidle");
      return;
    }

    if (step.type === "wait") {
      await page.waitForTimeout(Number(step.ms || 1000));
      return;
    }

    throw new Error(`Unsupported checker step type: ${step.type}`);
}

export function classifyText(pageText, checker) {
  const normalized = normalize(pageText);

  const blockedMatch = findMatcher(normalized, checker.blockedMatchers);
  if (blockedMatch) {
    return {
      status: "blocked",
      message: `Manual attention needed: matched "${blockedMatch}"`
    };
  }

  const closedMatch = findMatcher(normalized, checker.closedMatchers);
  if (closedMatch) {
    return {
      status: "closed",
      message: `Appointments closed: matched "${closedMatch}"`
    };
  }

  const openMatch = findMatcher(normalized, checker.openMatchers);
  if (openMatch) {
    return {
      status: "open",
      message: `Appointments may be open: matched "${openMatch}"`
    };
  }

  return {
    status: "unknown",
    message: "Could not classify the page. Add the exact open/closed text to config/applicants.json."
  };
}

async function clickButton(page, step, applicant) {
  const texts = (step.texts || [step.text]).filter(Boolean).map((text) => renderTemplate(text, applicant));
  const nth = Number(step.nth || 0);

  for (const buttonText of texts) {
    const button = page.getByRole("button", { name: buttonText, exact: Boolean(step.exact) });
    if ((await button.count()) > nth) {
      await button.nth(nth).click();
      return;
    }

    const link = page.getByRole("link", { name: buttonText, exact: Boolean(step.exact) });
    if ((await link.count()) > nth) {
      await link.nth(nth).click();
      return;
    }
  }

  throw new Error(`Could not find button: ${texts.join(" / ")}`);
}

async function clickNearText(page, step, applicant) {
  const text = renderTemplate(step.text, applicant);
  const marker = page.getByText(text, { exact: Boolean(step.exact) }).first();
  await marker.waitFor({ state: "visible" });

  for (let ancestor = 1; ancestor <= 6; ancestor += 1) {
    const container = marker.locator(
      `xpath=ancestor::*[self::article or self::section or self::div or self::li or self::fieldset][${ancestor}]`
    );
    const action = container.locator("button, input[type='submit'], a").last();
    if ((await action.count()) > 0) {
      await action.click();
      return;
    }
  }

  throw new Error(`Could not find an action near text: ${text}`);
}

async function findField(page, step, applicant, fallbackTag) {
  for (const label of step.labels || []) {
    const locator = page.getByLabel(renderTemplate(label, applicant), { exact: Boolean(step.exact) });
    if ((await locator.count()) > 0) return locator.first();
  }

  for (const selector of step.selectors || []) {
    const locator = page.locator(selector);
    if ((await locator.count()) > 0) return locator.first();
  }

  if (Number.isInteger(step.nth)) {
    const locator = page.locator(fallbackTag).nth(step.nth);
    if ((await locator.count()) > 0) return locator;
  }

  throw new Error(`Could not find field for ${step.labels?.join(" / ") || step.selectors?.join(" / ")}`);
}

async function selectByText(page, step, applicant) {
  const wanted = normalize(renderTemplate(step.text, applicant));
  const selects = await candidateSelects(page, step.selectors);

  for (const select of selects) {
    const options = await select.locator("option").evaluateAll((items) =>
      items.map((item) => ({
        label: item.textContent || "",
        value: item.value,
        disabled: item.disabled
      }))
    );
    const match = options.find((option) => !option.disabled && normalize(option.label).includes(wanted));
    if (match) {
      await select.selectOption(match.value);
      return;
    }
  }

  throw new Error(`Could not find select option containing: ${renderTemplate(step.text, applicant)}`);
}

async function selectFirstAvailable(page, step) {
  const selects = await candidateSelects(page, step.selectors);

  for (const select of selects) {
    const options = await select.locator("option").evaluateAll((items) =>
      items.map((item) => ({
        label: item.textContent || "",
        value: item.value,
        disabled: item.disabled
      }))
    );
    const match = options.find((option) => {
      const label = normalize(option.label);
      return !option.disabled && option.value && !label.includes("selecciona") && !label.includes("seleccione");
    });
    if (match) {
      await select.selectOption(match.value);
      return;
    }
  }

  throw new Error("Could not find an available option in the configured select field");
}

async function candidateSelects(page, selectors = []) {
  const results = [];
  const candidates = selectors.length > 0 ? selectors : ["select"];

  for (const selector of candidates) {
    const locator = page.locator(selector);
    const count = await locator.count();
    for (let index = 0; index < count; index += 1) {
      results.push(locator.nth(index));
    }
  }

  return results;
}

async function getPageText(page) {
  try {
    return await page.locator("body").innerText({ timeout: 5000 });
  } catch {
    return page.content();
  }
}

function findMatcher(text, matchers = []) {
  return matchers.find((matcher) => text.includes(normalize(matcher)));
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function renderTemplate(value, applicant) {
  return String(value)
    .replaceAll("{{id}}", applicant.id || "")
    .replaceAll("{{name}}", applicant.name || "")
    .replaceAll("{{documentNumber}}", applicant.documentNumber || "")
    .replaceAll("{{nationality}}", applicant.nationality || "")
    .replaceAll("{{documentPath}}", applicant.documentPath || "");
}

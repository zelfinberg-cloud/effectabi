import { expect, shot, test } from "./fixtures";

test("landing explains the product, limitations and links to the simulator", async ({ page, guard }) => {
  void guard;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every side effect your agent can cause");
  await expect(page.getByText("No exactly-once guarantee.")).toBeVisible();
  await expect(page.getByText("You could build this into your own runtime.")).toBeVisible();
  await shot(page, "landing");
  await page.getByTestId("cta-demo").click();
  await expect(page).toHaveURL(/\/simulator$/);
});

test("registry lists contracts and flags the unsafe sample", async ({ page, guard }) => {
  void guard;
  await page.goto("/registry");
  await expect(page.getByTestId("sim-banner")).toBeVisible();
  await expect(page.getByTestId("contract-row")).toHaveCount(8);
  await expect(page.getByTestId("kpi-flagged")).toContainText("1");
  await expect(page.getByTestId("contract-row").filter({ hasText: "data.purge_tenant" }).getByTestId("lint-badge")).toHaveAttribute("data-state", "error");
  await shot(page, "registry");
  await page.getByTestId("contract-row").filter({ hasText: "payments.refund_charge" }).click();
  await expect(page).toHaveURL(/registry\/payments\.refund_charge$/);
  await expect(page.getByTestId("contract-detail")).toContainText("{input.charge_id}:{input.amount_cents}");
  await expect(page.getByTestId("mcp-preview")).toContainText("destructiveHint");
  await expect(page.getByTestId("lint-findings")).toContainText("No findings");
  await shot(page, "contract");
});

test("unsafe contract detail shows lint errors", async ({ page, guard }) => {
  void guard;
  await page.goto("/registry/data.purge_tenant");
  for (const rule of ["EA002", "EA005", "EA006"]) await expect(page.getByTestId("lint-findings")).toContainText(rule);
});

test("simulator: live allow / approve / deny with reasons", async ({ page, guard }) => {
  void guard;
  await page.goto("/simulator");
  await expect(page.getByTestId("sum-allow")).toContainText("3");
  await page.getByTestId("plan-select").selectOption("billing-goodwill-batch");
  await expect(page.getByTestId("sum-approve")).toContainText("2");
  await expect(page.getByTestId("sum-deny")).toContainText("2");
  await expect(page.getByTestId("step-row").nth(1)).toHaveAttribute("data-decision", "deny");
  await expect(page.getByTestId("step-row").nth(1)).toContainText("exceeds the hard cap of 50000 cents");
  await shot(page, "simulator");
  const editor = page.getByTestId("plan-editor");
  const text = await editor.inputValue();
  await editor.fill(text.replace('"amount_cents": 80000', '"amount_cents": 4000'));
  await expect(page.getByTestId("step-row").nth(1)).toHaveAttribute("data-decision", "allow");
  await editor.fill("{ not json");
  await expect(page.getByTestId("plan-error")).toContainText("not valid JSON");
  await page.getByTestId("plan-select").selectOption("ops-cleanup");
  await expect(page.getByTestId("step-row").filter({ hasText: "billing.cancel_subscription" })).toContainText("UNKNOWN_EFFECT");
});

test("policy editor changes decisions, then restores the sample", async ({ page, guard }) => {
  void guard;
  await page.goto("/policy");
  await page.getByTestId("irreversible-always").check({ force: true });
  await page.getByTestId("policy-name").fill("strict-weekend");
  await expect(page.getByTestId("policy-json")).toContainText('"irreversible": "always"');
  await shot(page, "policy");
  await page.getByTestId("save-policy").click();
  await expect(page.getByTestId("policy-msg")).toContainText("strict-weekend");
  await page.goto("/simulator");
  await expect(page.getByTestId("sum-approve")).toContainText("2");
  await page.goto("/policy");
  await page.getByTestId("reset-policy").click();
  await expect(page.getByTestId("policy-msg")).toContainText("harbor-pine-production");
});

test("policy editor rejects an empty name", async ({ page, guard }) => {
  guard.allow(/\/api\/policy/);
  guard.allow(/422/);
  await page.goto("/policy");
  await page.getByTestId("policy-name").fill("");
  await page.getByTestId("save-policy").click();
  await expect(page.getByTestId("policy-msg")).toContainText("does not match");
});

test("evidence log shows a verified chain", async ({ page, guard }) => {
  void guard;
  await page.goto("/evidence");
  await expect(page.getByTestId("evidence-row")).toHaveCount(10);
  await expect(page.getByTestId("signature-badge")).toHaveAttribute("data-valid", "true");
  await expect(page.getByTestId("kpi-blocked")).toContainText("2");
  await shot(page, "evidence");
});

test("verify page detects tampering", async ({ page, guard }) => {
  void guard;
  await page.goto("/verify");
  await page.getByTestId("load-sample").click();
  await expect(page.getByTestId("chain-input")).toHaveValue(/effectabi\.evidence\.v1/);
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toHaveAttribute("data-overall", "VALID");
  await page.getByTestId("tamper").click();
  await page.getByTestId("verify").click();
  await expect(page.getByTestId("verify-result")).toHaveAttribute("data-overall", "INVALID");
  await expect(page.getByTestId("verify-result")).toContainText("seq 7");
  await shot(page, "verify");
});

test("settings: plans and 503 checkout stub", async ({ page, guard }) => {
  guard.allow(/\/api\/billing\/checkout/);
  guard.allow(/503/);
  await page.goto("/settings");
  for (const id of ["community", "pro", "team", "scale"]) await expect(page.getByTestId("plan-" + id)).toBeVisible();
  await expect(page.getByTestId("plan-team")).toContainText("$149");
  await page.getByTestId("checkout-pro").click();
  await expect(page.getByTestId("checkout-msg-pro")).toContainText("Billing is not configured");
  await shot(page, "settings");
});

test("mobile layout and security headers", async ({ page, guard, request }) => {
  void guard;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/simulator");
  await expect(page.getByTestId("sum-allow")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: "../../artifacts/mobile.png" });
  const res = await request.get("/registry");
  expect(res.headers()["content-security-policy"]).toContain("nonce-");
  expect(res.headers()["x-frame-options"]).toBe("DENY");
  const keys = await (await request.get("/.well-known/effectabi-keys.json")).json();
  expect(keys.keys[0].alg).toBe("Ed25519");
  expect((await request.get("/registry/nope.missing")).status()).toBe(404);
});

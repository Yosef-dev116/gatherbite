# GatherBite Web Ship Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the live GatherBite web app approve a real Domino's carryout order with an official quote, remove everything that does not ship, and deploy it on Vercel.

**Architecture:** An LLM planner proposes a candidate. A deterministic evidence collector checks it against a live store observation and an official price quote, and a guard vetoes any approval that has a non-passing check. All Domino's network access sits behind one provider interface. The work ships as three pull requests: cut, live path, deploy.

**Tech Stack:** Next.js 16.4 (App Router), React 19, TypeScript 5, Vercel AI SDK v7, Zod 4, Groq (`openai/gpt-oss-120b`), `tsx` + `node:test`, Vercel.

**Spec:** `docs/superpowers/specs/2026-11-10-gatherbite-web-ship-design.md`

## Global Constraints

- Read the matching guide in `node_modules/next/dist/docs/` before you write Next.js code (`AGENTS.md`).
- Every behavior change starts with a failing test. Watch it fail before you write code.
- Unknown evidence stays `UNKNOWN`. No default, zero, or name guess can turn it into a pass.
- The planner never approves and never supplies price evidence.
- At most one Domino's quote request per verified candidate.
- Version 1 is carryout only, whole pizzas only, menu prices only (no coupons).
- Do not push to or rewrite the branch `Yosef-dev116/spec-kit`.
- The owner approves each merge to `main` and each production deploy. Stop and ask at those points.
- Commit with `git -c user.name="Yosef  Mekonnen" -c user.email="ymekonnen@upei.ca" commit ...`. This workspace has no git identity configured. End each message with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`.
- Never put a secret, a street address, or a session value in a file, a test fixture, or a commit.
- Wording stays: "not affiliated with Domino's", "not a medical guarantee".

**Check commands** (used in every task as "the full check"):

```bash
npx next typegen && npx tsc --noEmit
npm test
npm run lint
npm run build
```

## Review Focus

Each line names a condition that the spec implies and the task that owns its test.

1. **Every supported store is closed.** The organizer gets a plain "stores are closed" reason, and no model call runs. Test in Task 9.
2. **The quote request hangs.** It stops after 8 seconds and the budget check is `UNKNOWN`. Test in Task 8.
3. **Domino's merges, drops, or changes a line in the quote.** The quote is `UNKNOWN`, never a partial price. Test in Task 8.
4. **The price changes between evaluation and handoff.** The guide shows the new quote, or the selection is `NOT_VERIFIED` if it is now over budget. Test in Task 9.
5. **A live topping name is not in the dietary table** (for example a new topping, or a name with `*`). A `*` suffix still matches. Any other unknown name is `UNKNOWN`. Test in Task 7.

---

# PR 1: Cut and base

Branch: the current branch. Target: `main`.

### Task 1: Rebase onto the release candidate and get a green baseline

**Files:**
- Modify: `package-lock.json` (only if `npm ci` fails)

- [ ] **Step 1: Rebase**

```bash
git fetch origin
git rebase --onto 0105a88 7af6fa3
```

Expected: the dietary fix, the two design commits, and this plan sit on top of `0105a88`. `git log --oneline -6` shows `0105a88` below them. Commit `a2b2c70` is not in the history.

- [ ] **Step 2: Install**

Run: `rm -rf node_modules && npm ci`
If it fails with a lockfile error, run `npm install`, confirm that only `package-lock.json` changed, and run `npm ci` again. Expected: exit 0.

- [ ] **Step 3: Run the full check**

Expected: all four commands exit 0. Record the `npm test` pass count in the commit message of Step 4 (expected 543).

- [ ] **Step 4: Commit the lockfile if it changed**

```bash
git add package-lock.json && git commit -m "chore: sync the lockfile so npm ci passes"
```

### Task 2: Delete the Little Caesars path and the legacy comparison

**Files:**
- Delete: `src/lib/agent.ts`, `src/lib/agent-loop.ts`, `src/lib/verify.ts`, `src/lib/verify.test.ts`, `src/lib/scoring.ts`, `src/lib/scoring.test.ts`, `src/lib/menu.ts`, `src/lib/order-input-schema.ts`, `src/lib/order-input-schema.test.ts`, `src/lib/food-buffer.test.ts`, `src/lib/add-buffer.test.ts`, `src/lib/new-restrictions.test.ts`, `src/lib/gatherbite.ts`, `src/lib/gatherbite.test.ts`, `src/data/menu-10088.json`, `src/components/OrderResult.tsx`, `src/lib/restaurants/dominosCompare.ts`, `src/app/compare-dominos/page.tsx`, `src/lib/restaurants/dominosPreferences.ts`, `src/lib/restaurants/dominosPreferences.test.ts`
- Modify: `src/lib/types.ts` (keep only `Restriction`, `ALL_RESTRICTIONS`, `RESTRICTION_LABELS`, `PizzaPreference`, `ALL_PIZZA_PREFERENCES`, `PIZZA_PREFERENCE_LABELS`, `DietaryGroupInput`)
- Modify: `src/lib/groq.ts` (remove the `AGENT_MODEL` export) and `src/lib/groq.test.ts` if it names it
- Modify: `src/lib/restaurants/dominosDietary.ts` (remove `evaluateDominosDietary`, `evaluateDominosDeal`, `isCustomizableToppingDeal`, and the constants only they use)
- Modify: `src/lib/restaurants/dominosDietary.test.ts` (remove the sections that call the removed functions: "A real, customizable Domino's deal...", "Impossible dietary combinations...", and every `evaluateDominosDietary` case. Keep every `evaluateConfiguredDominosPizza` case.)
- Modify: `src/lib/restaurants/dominos.test.ts` (keep Scenarios 1, 1b, 2, 3. Remove Scenarios 4 to 14 and the `dominosCompare` import.)
- Modify: `src/lib/gatherbite-final.test.ts` (remove the `dominosPreferences.test` import)
- Modify: `package.json` scripts: remove `test:verify`, `test:scoring`, `test:input`, `test:buffer`, `test:add-buffer`, `test:restrictions`, `test:gatherbite`. Set `"test": "npm run test:dominos && npm run test:dominos-dietary && npm run test:gatherbite-final"`.

`dominosPreferences.ts` is deleted because only its own test imports it.

- [ ] **Step 1: Delete and edit the files above**

- [ ] **Step 2: Prove that nothing still refers to the deleted code**

```bash
git grep -n -E "verifyPlan|buildOrder|dominosCompare|compare-dominos|menu-10088|OrderResult|AGENT_MODEL|evaluateDominosDeal|dominosPreferences" -- src scripts package.json
```

Expected: no output.

- [ ] **Step 3: Run the full check**

Expected: all four commands exit 0. `npm run build` output lists no `/compare-dominos` route.

- [ ] **Step 4: Commit**

```bash
git add -A && git commit -m "refactor: remove the Little Caesars path and the legacy Domino's comparison"
```

### Task 3: Delete the eve spike

**Files:**
- Delete: `agent/` (whole directory)
- Modify: `package.json` (remove the `eve` dev dependency and the scripts `eve:info`, `eve:build`, `eve:dev`, `test:eve-spike`)
- Modify: `.gitignore` (remove `/.eve/`), and `eslint.config.mjs` / `tsconfig.json` only if they name `agent` or `eve`
- Modify: `package-lock.json` (through `npm install`)

- [ ] **Step 1: Delete, edit, then run `npm install`**

- [ ] **Step 2: Verify**

Run: `git grep -n -w -E "eve" -- . ':!package-lock.json' ':!docs'` Expected: no output.
Run: `npm ci` and the full check. Expected: exit 0.

- [ ] **Step 3: Commit**

```bash
git add -A && git commit -m "refactor: remove the eve agent spike"
```

### Task 4: Reduce cart preparation to a verified guided handoff

The executor modes, the browser driver, the cart guard, the cart comparator, and the post-execution verification cannot run in production. After this task, cart preparation is: refresh live data, verify the selected candidate again, return the guide.

A behavior change that the owner should know: the guide is returned only when the fresh verification approves. Before, a guide came back with every result.

**Files:**
- Delete: `src/lib/cart/dominosCartExecutor.ts`, `dominosCartExecutor.test.ts`, `dominosCartGuard.ts`, `dominosCartGuard.test.ts`, `dominosCartComparator.ts`, `dominosCartComparator.test.ts`, `src/lib/cart/fixtures/dominos-cart.fixture.ts`
- Modify: `src/lib/cart/contracts.ts`, `src/lib/cart/prepareCart.ts`, `src/lib/cart/prepareCart.test.ts`
- Modify: `src/components/CartPreparation.tsx`, `src/app/page.tsx` (demo result), `src/components/GatherBiteResults.test.tsx`, `src/app/api/gatherbite/cart/prepare/route.test.ts`
- Modify: `src/lib/gatherbite-final.test.ts` (remove the three deleted test imports)

**Interfaces:**
- Produces, in `src/lib/cart/contracts.ts`:

```ts
export type CartPreparationStatus = "GUIDE_READY" | "NOT_VERIFIED" | "UNAVAILABLE";
export interface CartPreparationResult {
  status: CartPreparationStatus;
  /** Non-null only when status is GUIDE_READY. */
  guide: GuidedOrderHandoff | null;
  reason: string | null;
}
```

`GuidedOrderHandoff` and `PrepareCartInput` do not change. Every other type in the file is removed.

- Produces, in `src/lib/cart/prepareCart.ts`:

```ts
export interface PrepareCartDependencies {
  refreshObservation: (input: GatherBiteInput) => Promise<DominosObservationContext>;
  verifyCandidate: typeof runDominosVerifier;
  deadlineMs?: number;
}
export async function prepareSelectedDominosCart(
  candidateInput: unknown, input: GatherBiteInput, deps: PrepareCartDependencies,
  onEvent?: CartEventSink, externalSignal?: AbortSignal,
): Promise<CartPreparationResult>
```

`InvalidCartCandidateError`, `CartEventSink`, `rebindCandidateToObservation`, the deadline logic, and `createDefaultPrepareCartDependencies(signal?)` stay.

- [ ] **Step 1: Rewrite `prepareCart.test.ts` first**

Keep the existing fixtures and fakes that still apply. The file must hold these tests, with these assertions:

```ts
test("a malformed candidate throws InvalidCartCandidateError and never calls the verifier")
test("a fresh APPROVE returns GUIDE_READY with the guide for the original candidate", ...)
//   assert.equal(result.status, "GUIDE_READY");
//   assert.deepEqual(result.guide, buildGuidedHandoff(originalCandidate));
//   assert.equal(result.reason, null);
test("a fresh REJECT returns NOT_VERIFIED with the verifier's reason and no guide", ...)
//   assert.equal(result.status, "NOT_VERIFIED"); assert.equal(result.guide, null);
//   assert.equal(result.reason, "<the REJECT decision's first reason>");
test("a VERIFIER_ERROR returns NOT_VERIFIED and no guide")
test("a candidate bound to an old snapshot is rebound to the refreshed observation before verification")
test("a product that is no longer in the refreshed catalog returns NOT_VERIFIED without a verifier call")
test("a failed live-data refresh returns UNAVAILABLE without a verifier call")
test("a verifier call that never resolves returns UNAVAILABLE after the deadline", { timeout: 2_000 }, ...)
test("an external abort signal stops preparation before the deadline", { timeout: 2_000 }, ...)
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx tsx --test src/lib/cart/prepareCart.test.ts`
Expected: FAIL (the new statuses do not exist).

- [ ] **Step 3: Change `contracts.ts` and `prepareCart.ts` to the interfaces above, and delete the files listed**

- [ ] **Step 4: Update the UI and the route test**

`CartPreparation.tsx` renders three states: `GUIDE_READY` shows the guide (existing guide presentation), `NOT_VERIFIED` shows the reason and the text "Run the check again before you order.", `UNAVAILABLE` shows the reason. In `page.tsx`, the demo result becomes `{ status: "GUIDE_READY", guide: buildGuidedHandoff(option.candidate), reason: "DEMO MODE — simulated data; no live check ran." }`. Update the two UI test files and the route test to the new shape.

- [ ] **Step 5: Run the full check**

Expected: all four commands exit 0.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "refactor: reduce cart preparation to a verified guided handoff"
```

### Task 5: Docs, README, CI, and the pull request

**Files:**
- Delete: `docs/demo/`, `docs/deployment/`, `docs/research/`, `docs/superpowers/plans/2026-08-14-gatherbite-hackathon-final.md`, `docs/superpowers/specs/2026-08-14-gatherbite-hackathon-final-design.md`
- Modify: `README.md`
- Create: `.github/workflows/ci.yml`

- [ ] **Step 1: Delete the old documents**

- [ ] **Step 2: Rewrite `README.md`**

Sections, in order: what GatherBite is (two sentences); current status (the live path cannot approve yet, PR 2 fixes it, demo mode works); architecture (planner, verifier agent, evidence collector `src/lib/restaurants/dominosEvidence.ts`, guard `src/lib/agents/verifierGuard.ts`); what it does not do (the spec's anti-goals); run locally; tests (the real `npm test` count from this branch); environment variables; license. Remove every mention of `verify.ts`, Little Caesars, eve, and the deleted cart code. Every statement must match the code.

- [ ] **Step 3: Add `.github/workflows/ci.yml`**

One job on `ubuntu-latest`, triggered by `pull_request` and by `push` to `main`. Steps: checkout, set up Node 24 with the npm cache, `npm ci`, `npx next typegen`, `npx tsc --noEmit`, `npm test`, `npm run lint`, `npm run build`. Use the current major versions of `actions/checkout` and `actions/setup-node`. No secrets.

- [ ] **Step 4: Run the full check, then commit**

```bash
git add -A && git commit -m "docs: remove hackathon documents, rewrite the README, add CI"
```

- [ ] **Step 5: Push and open PR 1**

```bash
git push -u origin HEAD
gh pr create --base main --title "Cut legacy paths and base on the web release candidate" --body "<summary, the deletions, the cart behavior change, test counts>"
```

Expected: the CI job passes on the pull request. **Stop. Ask the owner to approve the merge.**

---

# PR 2: Make the live path correct

Branch: `Yosef-dev116/live-path`, created from `main` after PR 1 merges. If PR 1 is not merged yet, create it from the PR 1 branch and say so in the PR body.

### Task 6: Real-menu fixture and parser alignment

**Files:**
- Create: `src/lib/restaurants/fixtures/dominos-live-menu.fixture.ts`
- Create: `src/lib/restaurants/dominosLiveMenu.test.ts`
- Modify: `src/lib/restaurants/dominos.ts` (`extractToppingOptions`, `extractVariants`)
- Modify: `src/lib/gatherbite-final.test.ts` (import the new test)

**Interfaces:**
- Produces: `DOMINOS_LIVE_MENU_FIXTURE` (a raw menu object) and `DOMINOS_LIVE_PROFILE_FIXTURE` (a raw profile object: open, online, carryout allowed, no address text beyond the city).
- Produces: `DominosToppingOption.category` is now a normalized kind: `"Sauce"` when the live entry has `Tags.Sauce`, `"Cheese"` when it has `Tags.Cheese`, otherwise `"Pizza"`. Only entries from `Toppings.Pizza` are read.
- Produces: `DominosVariant.crustCode` falls back to the live `FlavorCode`.

- [ ] **Step 1: Build the fixture from a real response**

Fetch `https://order.dominos.ca/power/store/10950/menu?lang=en&structured=true` once. Cut it down to:
- `Products`: `S_PIZZA`, `S_PIZMX`, `S_PIZPX`, `S_PIZVX`, and one non-pizza product
- `Variants`: `12SCREEN`, `14SCREEN`, `12THIN`, `P10IGFZA`, `12SCMEATZA`, `12SCPFEAST`, `12SCVEGGIE`, and one variant of the non-pizza product
- `Toppings.Pizza`: all entries, with their `Tags`
- `Toppings.Sandwich`: all entries (this proves the code collision on `C`)
- `Flavors.Pizza`, `Sizes.Pizza`, and one coupon

Keep field names and values exactly as received. Remove nothing inside a kept entry.

- [ ] **Step 2: Write the failing tests in `dominosLiveMenu.test.ts`**

Parse the fixture through `getDominosStoreSnapshot("10950")` with a stubbed `global.fetch` (same pattern as `dominos.test.ts`), then `buildDominosCatalog`.

```ts
test("live variants take their crust from FlavorCode", ...)
//   assert.equal(catalog.variantsByCode.get("12SCMEATZA")?.crustCode, "HANDTOSS");
//   assert.equal(catalog.variantsByCode.get("12SCMEATZA")?.trustedSlices, 8);
test("pizza sauce and cheese resolve from Toppings.Pizza with a normalized kind", ...)
//   assert.deepEqual(catalog.toppingsByCode.get("X"), { code: "X", name: "Pizza Sauce", category: "Sauce" });
//   assert.deepEqual(catalog.toppingsByCode.get("C"), { code: "C", name: "Cheese", category: "Cheese" });
//   assert.equal(catalog.toppingsByCode.get("P")?.category, "Pizza");
test("a specialty product keeps its live default toppings", ...)
//   assert.deepEqual(catalog.productsByCode.get("S_PIZMX")?.defaultToppingCodes, ["X", "C", "P", "H", "B", "S"]);
test("a plain pizza for a vegetarian group passes menu integrity on the live menu", ...)
//   candidate line: S_PIZZA / 12SCREEN / size "12" / crust "HANDTOSS" / sauce "X" / cheese "C" / toppings []
//   assert.equal(evidence.checks.menuIntegrity.status, "PASS");
test("a MeatZZa that protects a vegetarian group fails the dietary check on the live menu", ...)
//   candidate line: S_PIZMX / 12SCMEATZA / sauce "X" / cheese "C" / toppings []
//   assert.equal(evidence.checks.menuIntegrity.status, "PASS");
//   assert.equal(evidence.checks.dietary.status, "FAIL");
```

Build the evidence context the same way `dominosEvidence.test.ts` does (known price evidence bound to the candidate, carryout).

- [ ] **Step 3: Run and watch them fail**

Run: `npx tsx --test src/lib/restaurants/dominosLiveMenu.test.ts`
Expected: FAIL. The crust is `null` and the category of `C` is `"Sandwich"`.

- [ ] **Step 4: Change the parser**

In `extractToppingOptions`, read only `Toppings.Pizza` and set `category` from `Tags`. In `extractVariants`, use `FlavorCode` when `CrustCode` and `Crust.Code` are absent.

- [ ] **Step 5: Run the new tests and the full check**

Expected: PASS. If an older test built a topping with a category other than `Sauce`, `Cheese`, or `Pizza`, change the test data, not the rule.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "fix: read crust, sauce, and cheese from the live Domino's menu shape"
```

### Task 7: Dietary table from the October 2026 guide

**Files:**
- Modify: `src/lib/restaurants/dominosDietary.ts`, `src/lib/restaurants/dominosDietary.test.ts`
- Modify: `src/lib/restaurants/dominosEvidence.ts` (`configuredEvaluation` passes the crust code)
- Modify: `src/components/DecisionReview.tsx`, `src/components/GatherBiteResults.test.tsx`

**Interfaces:**
- Produces:

```ts
export const DIETARY_GUIDE = {
  title: "Domino's Canada Nutrition Guide",
  fileDate: "2026-10-07",
  url: "https://www.dominos.ca/assets/build/market/CA/_en/pdf/Canadian-Nutrition-Guide-Final-Secure.pdf",
  sha256: "<hash of the downloaded file>",
} as const;
export function normalizeComponentName(name: string): string;
export interface ConfiguredPizzaComponents {
  crustCode: string | null;   // was crustName
  sauceName: string | null; cheeseName: string | null; toppingNames: string[];
}
```

- [ ] **Step 1: Get the guide text**

```bash
mkdir -p /tmp/dominos-guide && cd /tmp/dominos-guide
curl -s -o guide.pdf "<DIETARY_GUIDE.url>" && shasum -a 256 guide.pdf && pdftotext -layout guide.pdf guide.txt
```

Do not commit the PDF or the text. If the PDF metadata date is no longer 2026-10-07, use the new date and say so in the PR body.

- [ ] **Step 2: Rebuild the profiles with these rules**

For every component (crust, sauce, cheese, topping) that has a row in the allergen matrix:

| Restriction | Source | Rule |
|---|---|---|
| `dairyFree` | Milk column | `C` gives `CONTAINS`, `MC` gives `MAY_CONTAIN`, blank gives `SAFE` |
| `noEgg` | Eggs column | same |
| `noSoy` | Soy column | same |
| `noMustard` | Mustard column | same |
| `glutenFriendly` | Wheat and Gluten columns | the worse of the two |
| `noPork`, `noBeef`, `noChicken` | ingredient statement | `CONTAINS` if the statement names that meat (pork, ham, bacon count as pork). `SAFE` if the statement exists and does not. |
| `vegetarian` | ingredient statement | `CONTAINS` if it names meat, poultry, fish, or gelatin. Otherwise `SAFE`. |
| `vegan` | both | `CONTAINS` if not vegetarian, or Milk or Eggs is `C`, or the statement names honey. `MAY_CONTAIN` if Milk or Eggs is `MC`. Otherwise `SAFE`. |

Plain vegetables and fruit that the matrix lists with no marks (for example mushrooms, onions, green peppers, tomatoes, pineapple, olives, spinach) are `SAFE` for the meat, vegetarian, and vegan restrictions, even when the guide gives them no ingredient statement. Name each one explicitly in the table.

A component with no matrix row is `UNKNOWN` for the allergen restrictions. A component with no ingredient statement is `UNKNOWN` for the meat, vegetarian, and vegan restrictions. Read matrix cells by column position, not by order on the line. Each profile's `source` string names the guide section it came from.

- [ ] **Step 3: Match names and crusts explicitly**

`normalizeComponentName` trims, lowercases, and removes one trailing `*`. After that, a live name matches a profile only by exact name or by an entry in one explicit alias list (singular and plural forms, for example `mushroom` to `mushrooms`). Select the crust profile by exact live code from this list: `HANDTOSS`, `THIN`, `GLUTENF`, `NPAN`, `HANDTOSSTHIN`, `STUFFED`. Any other code or name is `UNKNOWN`. Delete the regex crust detection.

- [ ] **Step 4: Update `dominosDietary.test.ts` first, and watch it fail**

Change every expected value to the new guide's value. Add these tests (`evaluate` is `evaluateConfiguredDominosPizza`):

```ts
// values below are from the October 2026 matrix; confirm each against guide.txt
check("hand tossed crust: soy is MAY_CONTAIN", evaluate({ crustCode: "HANDTOSS", ... }, ["noSoy"]).status === "MAY_CONTAIN");
check("gluten free crust: glutenFriendly is SAFE", evaluate({ crustCode: "GLUTENF", ... }, ["glutenFriendly"]).status === "SAFE");
check("an unknown crust code is UNKNOWN", evaluate({ crustCode: "MYSTERY", ... }, ["glutenFriendly"]).status === "UNKNOWN");
check("a trailing * still matches", normalizeComponentName("Cheddar*") === "cheddar");
check("live singular names match", evaluate({ ..., toppingNames: ["Mushroom", "Onion", "Green Pepper"] }, ["vegetarian"]).status === "SAFE");
check("a name that is not in the table is UNKNOWN", evaluate({ ..., toppingNames: ["Truffle Oil"] }, ["vegetarian"]).status === "UNKNOWN");
```

- [ ] **Step 5: Implement, then run `npm run test:dominos-dietary` and the full check**

Expected: PASS. Update other tests that passed `crustName`.

- [ ] **Step 6: Show the guide date in the UI**

In `DecisionReview.tsx`, under the dietary line, render: `Dietary data: Domino's Canada Nutrition Guide, file dated 2026-10-07. Not a medical guarantee.` Build the text from `DIETARY_GUIDE`. First add a test in `GatherBiteResults.test.tsx` that the rendered review contains `DIETARY_GUIDE.fileDate`, and watch it fail.

- [ ] **Step 7: Independent review of the table**

Dispatch a fresh reviewer that did not write the table. Give it `guide.txt` and `dominosDietary.ts`. It derives every profile value again from the guide and reports each difference with the guide line. Fix every confirmed difference. Put the reviewer's result in the PR body.

- [ ] **Step 8: Commit**

```bash
git add -A && git commit -m "fix: rebuild the dietary table from the October 2026 Domino's Canada guide"
```

### Task 8: Official quote client

**Files:**
- Create: `src/lib/restaurants/dominosQuote.ts`, `src/lib/restaurants/dominosQuote.test.ts`
- Create: `src/lib/restaurants/fixtures/dominos-quote.fixture.ts` (two real responses, cut down: one success, one with `InvalidOptionPartRemoved`)
- Modify: `src/lib/gatherbite-final.test.ts`

**Interfaces:**
- Consumes: `createDominosCandidatePriceBinding`, `resolveDominosPriceEvidence`, `DominosPriceEvidence` from `dominosServiceability.ts`. `DominosCatalog`.
- Produces:

```ts
export const DOMINOS_QUOTE_URL = "https://order.dominos.ca/power/price-order";
export const DOMINOS_QUOTE_TIMEOUT_MS = 8_000;
export type QuoteCandidate = (input: {
  candidate: DominosCandidate; catalog: DominosCatalog; observedAt: string; signal?: AbortSignal;
}) => Promise<DominosPriceEvidence>;
/** Returns the request body, or the reason this candidate cannot be quoted. */
export function buildDominosQuoteRequest(candidate: DominosCandidate, catalog: DominosCatalog):
  { ok: true; body: unknown } | { ok: false; reason: string };
export function fetchDominosQuote(
  input: Parameters<QuoteCandidate>[0] & { fetchImpl?: typeof fetch },
): Promise<DominosPriceEvidence>;
```

**Request (observed working on 2026-11-10).** `POST` with headers `Content-Type: application/json`, `Accept: application/json`, `DPZ-Market: CANADA`, `DPZ-Language: en`. Body:

```json
{"Order":{"Address":{},"Coupons":[],"CustomerID":"","Extension":"","OrderChannel":"OLO",
"OrderMethod":"Web","LanguageCode":"en","ServiceMethod":"Carryout",
"SourceOrganizationURI":"order.dominos.ca","StoreID":"<storeId>","Tags":{},"Version":"1.0",
"NoCombine":true,"Partners":{},"Payments":[],
"Products":[{"Code":"<variantCode>","Qty":1,"ID":1,"isNew":true,"Options":{}}]}}
```

**Which lines can be quoted in version 1.** Let "named" be the line's sauce, cheese, and topping codes, and "defaults" be the product's `defaultToppingCodes`.

Apply the rules in this order.

1. Not supported: a deal code, a delivery candidate, a null sauce or cheese, or a topping quantity above 1. Return `{ ok: false, reason }`. No request is sent.
2. Named is a subset of defaults: send `"Options": {}`. Domino's prices the product as it ships.
3. The product's defaults are exactly one sauce and one cheese: send every named code as `"<code>": {"1/1": "1"}`.
4. Anything else (extra toppings on a specialty product): return `{ ok: false, reason }`. No request is sent.

**Response.** The evidence is `KNOWN` only when all of these hold. Otherwise return `status: "UNKNOWN"` with a short reason.

- HTTP 200, top-level `Status` is `0` or `1`.
- `Order.StoreID` equals the candidate store, `Order.ServiceMethod` is `Carryout`, `Order.Market` is `CANADA`, `Order.Currency` is `CAD`.
- `Order.Products` has the same length and order as the candidate lines. For each: `Code` equals the variant code, `Qty` equals the quantity, `Status` is `0`, and there is no `StatusItems`.
- For each product, the names in `descriptions[0].value` (split on `, `, with a leading `Extra `, `Light `, or `Double ` removed, compared without case and without a trailing `*`) equal the set of live names of named plus defaults.
- `Order.Amounts.Discount` is `0`. `Menu`, `Surcharge`, `DeliveryFee`, `Bottle`, `Tax`, `Customer` are finite numbers.

Map: subtotal `Menu`, tax `Tax`, fees `Surcharge + DeliveryFee + Bottle`, total `Customer`. Pass them to `resolveDominosPriceEvidence` as `liveQuote` with `source: "Domino's official price-order quote"` and the candidate binding. That function already rejects amounts that do not add up.

- [ ] **Step 1: Confirm the three request rules by direct test, and save the fixtures**

Send at most four quote requests to store 10950 while it is open: a plain `12SCREEN` with `Options {}`, a `12SCREEN` with `X`, `C`, `P`, a `12SCMEATZA` with `Options {}`, and a `12SCREEN` with one invalid topping code. Confirm that the descriptions match the rules above. If a rule does not hold, stop and report. Do not guess a different shape.

- [ ] **Step 2: Write the failing tests in `dominosQuote.test.ts`**

Use the catalog from `DOMINOS_LIVE_MENU_FIXTURE` and a fake `fetchImpl`.

```ts
test("a plain default pizza sends empty Options and the CANADA market header")
//   assert.equal(sentHeaders["DPZ-Market"], "CANADA"); assert.deepEqual(sentBody.Order.Products[0].Options, {});
test("a build-your-own pizza with pepperoni sends every named code at 1/1")
test("a successful quote becomes KNOWN evidence bound to the candidate")
//   assert.equal(evidence.status, "KNOWN"); assert.equal(evidence.kind, "LIVE_QUOTE");
//   assert.equal(evidence.candidateBinding, createDominosCandidatePriceBinding(candidate));
//   subtotal/tax/total equal the fixture's Menu/Tax/Customer
test("a product with InvalidOptionPartRemoved is UNKNOWN")
test("a response with fewer products than candidate lines is UNKNOWN")
test("a description that lists a different component set is UNKNOWN")
test("a discount in Amounts is UNKNOWN")
test("a wrong store, market, or service method in the response is UNKNOWN")
test("HTTP 500, invalid JSON, and Status -1 are each UNKNOWN")
test("a request that never resolves is UNKNOWN after DOMINOS_QUOTE_TIMEOUT_MS", { timeout: 10_000 }, ...)
test("a deal code, a delivery candidate, a null cheese, and a double topping are UNKNOWN with no request sent")
//   assert.equal(fetchCalls, 0);
test("an abort signal stops the request and returns UNKNOWN")
```

- [ ] **Step 3: Run and watch them fail, implement, run again**

Run: `npx tsx --test src/lib/restaurants/dominosQuote.test.ts`. Expected after implementation: PASS. `fetchDominosQuote` never throws.

- [ ] **Step 4: Full check, then commit**

```bash
git add -A && git commit -m "feat: add the official Domino's carryout quote as price evidence"
```

### Task 9: Provider boundary and quote wiring

**Files:**
- Create: `src/lib/restaurants/provider.ts`, `src/lib/restaurants/provider.test.ts`
- Modify: `src/lib/restaurants/dominosEvidence.ts` (`checkBudget`), `dominosEvidence.test.ts`
- Modify: `src/lib/gatherbite/agentLoop.ts`, `agentLoop.test.ts`
- Modify: `src/lib/agents/dominosPlanner.ts`, `dominosPlanner.test.ts`
- Modify: `src/lib/gatherbite/orchestrator.ts`, `orchestrator.test.ts`
- Modify: `src/lib/cart/prepareCart.ts`, `prepareCart.test.ts`
- Modify: `src/lib/cart/dominosCartFallback.ts`, `dominosCartFallback.test.ts`

**Interfaces:**
- Consumes: `QuoteCandidate`, `fetchDominosQuote` (Task 8). `observeSupportedDominosStores`.
- Produces, in `provider.ts`:

```ts
export interface RestaurantProvider {
  readonly id: string;
  observeStores: typeof observeSupportedDominosStores;
  quoteCandidate: QuoteCandidate;
}
export const dominosProvider: RestaurantProvider; // id "dominos"
```

- Changes:
  - `GatherBiteDependencies`: `provider: RestaurantProvider` replaces `observeStores`. `supportedStoreIds` and `SUPPORTED_STORE_IDS` stay in `orchestrator.ts`.
  - `PlannerDependencies`, `VerifyObservedDominosCandidateInput`, and `PrepareCartDependencies` each gain `quoteCandidate: QuoteCandidate`.
  - `verifyObservedDominosCandidate` calls `quoteCandidate({ candidate, catalog, observedAt: observation.observedAt, signal })` and passes the result as `priceEvidence`. The hardcoded `UNKNOWN` evidence is removed.
  - `buildGuidedHandoff(candidate, pricing?)`, where `pricing` is `{ subtotalCad, taxCad, feesCad, totalCad }`. When given, the price lines use it.
  - `createDefaultGatherBiteDependencies` and `createDefaultPrepareCartDependencies` use `dominosProvider` for both the store observation and the quote.
- After this task, no file outside `provider.ts`, `dominosCatalog.ts`, `dominos.ts`, `dominosQuote.ts`, and tests calls a Domino's network function.

- [ ] **Step 1: Budget check accepts "no claim". Test first.**

In `dominosEvidence.test.ts`:

```ts
test("a candidate with no price claim is judged on the quoted total alone", ...)
//   expectedPricing all null + KNOWN evidence total 17.24 + budget 50
//   assert.equal(evidence.checks.budget.status, "PASS");
test("a candidate with no price claim still fails when the quote exceeds the budget", ...)
//   budget 10 → status "FAIL", code "BUDGET_EXCEEDED"
test("a partial price claim is still CANDIDATE_PRICE_INCOMPLETE", ...)
test("a full price claim that differs by one cent is still CANDIDATE_PRICE_MISMATCH", ...)
```

Run, watch the first one fail, then change `checkBudget`: when all four `expectedPricing` fields are null, skip the comparison with the candidate and go to the budget comparison.

- [ ] **Step 2: Wire the quote through the loop. Tests first.**

- `agentLoop.test.ts`: "verification asks for exactly one quote per candidate and uses it as price evidence" (a fake `quoteCandidate` that returns `KNOWN`; assert it was called once with the candidate and the store's catalog, and that the budget check is `PASS`). "a quote function that rejects makes the budget check UNKNOWN, not an exception".
- `prepareCart.test.ts`: "the guide shows the fresh quote" (assert `result.guide` deep-equals `buildGuidedHandoff(candidate, quotedPricing)`). "a fresh quote over budget returns NOT_VERIFIED" (Review Focus 4).
- `dominosCartFallback.test.ts`: "given pricing, the price lines show it" (the lines contain `Total: $34.50 CAD.`).

Then implement the interface changes above.

- [ ] **Step 3: Add the provider and move the orchestrator onto it. Tests first.**

In `orchestrator.test.ts`:

```ts
test("an evaluation runs end to end on a fake provider with no network call", ...)
//   global.fetch is replaced by a function that throws.
//   provider: observeStores returns a snapshot parsed from DOMINOS_LIVE_MENU_FIXTURE; quoteCandidate returns KNOWN evidence.
//   runPlanner: the real runDominosPlanner with a scripted mock model (pattern in dominosPlanner.test.ts).
//   verifyCandidate: the real runDominosVerifier with a `runner` that gathers evidence and returns APPROVE only if every check is PASS.
//   assert.notEqual(result.recommended, null);
//   assert.equal(result.recommended.evidence.checks.budget.status, "PASS");
test("when every supported store is closed for carryout, no planner runs and the reason says so", ...)
//   snapshots with isOpen false; runPlanner must not be called.
//   assert.equal(result.noViableReason, "The supported Domino's stores are closed or are not taking carryout orders right now.");
```

For the second test, `evaluateGatherBite` awaits the observation first. If no snapshot has `isOpen`, `isOnlineNow`, and `carryoutAvailable` all `true`, it skips the planner and sets that reason. A snapshot with unknown (`null`) values does not count as closed: the planner still runs.

In `provider.test.ts`: `dominosProvider.id === "dominos"`, and its two functions are the real ones.

- [ ] **Step 4: Prove the boundary**

```bash
git grep -n -E "getDominosStoreSnapshot|observeSupportedDominosStores|fetchDominosQuote" -- src ':!*.test.ts' ':!*.test.tsx' ':!src/lib/restaurants/provider.ts' ':!src/lib/restaurants/dominosCatalog.ts' ':!src/lib/restaurants/dominos.ts' ':!src/lib/restaurants/dominosQuote.ts'
```

Expected: no output, except `typeof` type references.

- [ ] **Step 5: Full check, then commit**

```bash
git add -A && git commit -m "feat: put Domino's access behind a provider and verify with the official quote"
```

### Task 10: Smaller planner input

**Files:**
- Modify: `src/lib/agents/dominosPlanner.ts` (`serializeDominosObservationForPlanner`, `buildPlannerPrompt`), `dominosPlanner.test.ts`

**Interfaces:**
- Produces: `serializeDominosObservationForPlanner(observation)` returns, per store: the store status fields it returns today, and `catalog` with `snapshotVersion`, `products` (pizza category only: `code`, `name`, `defaultToppingCodes`, `variantCodes`), `variants` (only variants of those products that have a non-null `trustedSlices`), and `components` (the pizza toppings). No `deals` key. The implementer may encode `variants` as rows under a header to save tokens.

- [ ] **Step 1: Write the failing tests**

```ts
test("the planner sees pizza products only, and no deals", ...)
//   serialize the live fixture: no "deals" key anywhere; the non-pizza product code is absent
//   every pizza product in the fixture is present with its defaultToppingCodes
test("variants without trusted slices are left out", ...)
test("the planner prompt states carryout only, no deals, and that the verifier sets the price", ...)
//   assert.match(prompt, /carryout only/i); assert.match(prompt, /do not use deals/i);
//   assert.match(prompt, /leave expectedPricing null/i);
```

- [ ] **Step 2: Implement, run the planner tests**

The prompt keeps its existing rules on candidate counts and adaptation. Remove the sentence about deal identifiers.

- [ ] **Step 3: Measure against the live menu**

With a one-off `tsx` command (do not commit it), observe both stores through `dominosProvider`, serialize, and print `JSON.stringify(result).length`. Target: 40,000 characters or fewer (about 10,000 tokens). If it is larger, leave out variants in this order until it fits: size `10` variants, then `STUFFED` crust variants. Never leave out default toppings. Record the final number and anything left out in the commit message and in Task 13's research note.

- [ ] **Step 4: Full check, then commit**

```bash
git add -A && git commit -m "feat: send the planner a pizza-only catalog"
```

### Task 11: Carryout only

**Files:**
- Modify: `src/lib/gatherbite/contracts.ts`, `contracts.test.ts`
- Modify: `src/app/api/gatherbite/route.ts`, `stream/route.ts`, `cart/prepare/route.ts`, and their tests
- Modify: `src/components/GroupRequirementsForm.tsx`, `GroupRequirementsForm.test.tsx`
- Modify: `src/app/privacy/page.tsx`

**Interfaces:**
- Produces: `PublicGatherBiteInputSchema` in `contracts.ts`. It accepts what `GatherBiteInputSchema` accepts, with these differences: a missing `serviceMethod` becomes `"carryout"`, any other value than `"carryout"` is an issue at path `["serviceMethod"]`, and `deliveryAddress` is removed from the output. `GatherBiteInputSchema` does not change.
- The three routes parse with `PublicGatherBiteInputSchema`. Their `validationMessage` maps path `serviceMethod` to `"GatherBite supports carryout only for now."`

- [ ] **Step 1: Write the failing tests**

```ts
// contracts.test.ts
test("the public input defaults to carryout")                 // parse without serviceMethod → "carryout"
test("the public input rejects delivery and either")          // issue path ["serviceMethod"]
test("the public input drops a delivery address")             // "deliveryAddress" in parsed.data === false
// each route test
test("a delivery request gets 400 and the carryout-only message")
// GroupRequirementsForm.test.tsx
test("the form has no fulfilment choice and no address field, and submits carryout")
```

- [ ] **Step 2: Implement**

The form removes the fulfilment radio group and the address fields, and shows one line: `Carryout from Domino's in Charlottetown or Stratford.` The privacy page removes the delivery address text and says: `GatherBite does not ask for or store an address.`

- [ ] **Step 3: Full check, then commit**

```bash
git add -A && git commit -m "feat: make version 1 carryout only"
```

### Task 12: Kill switch

**Files:**
- Create: `src/lib/gatherbite/liveSwitch.ts`, `liveSwitch.test.ts`
- Modify: the three API routes and their tests, `src/lib/gatherbite-final.test.ts`

**Interfaces:**
- Produces:

```ts
export const LIVE_EVALUATION_PAUSED_MESSAGE = "Live evaluation is paused. The demo still works.";
/** True only when GATHERBITE_LIVE_EVALUATION is exactly "off". */
export function liveEvaluationPaused(env?: Record<string, string | undefined>): boolean;
export function pausedResponse(): Response; // 503, JSON { error: message }, Cache-Control: no-store
```

- [ ] **Step 1: Write the failing tests**

`liveSwitch.test.ts`: `"off"` is paused. Unset, `"on"`, `""`, and `"OFF "` are not paused. Each route test: with the variable set to `off`, the route returns 503 with the message and never calls its evaluator. With it unset, behavior does not change. Restore the variable after each test.

- [ ] **Step 2: Implement**

Each route calls `liveEvaluationPaused()` at the start of the request, before it reads the body.

- [ ] **Step 3: Full check, then commit**

```bash
git add -A && git commit -m "feat: add a kill switch for live evaluation"
```

### Task 13: Show the quote, write the research note, open PR 2

**Files:**
- Modify: `src/lib/gatherbite/contracts.ts` (`VerifiedDominosOption`, its schema), `ranking.ts`, `ranking.test.ts`
- Modify: `src/lib/gatherbite/normalize.ts`, `normalize.test.ts`
- Modify: `src/components/DecisionReview.tsx`, `VerifiedOptions.tsx`, `GatherBiteResults.test.tsx`, `src/lib/gatherbite/demoFixture.ts`
- Create: `docs/research/2026-11-10-dominos-live-data.md`
- Modify: `README.md`

**Interfaces:**
- Produces: `VerifiedDominosOption.quote: { subtotalCad: number; taxCad: number; feesCad: number; totalCad: number } | null`. `ranking.ts` fills it from the budget check's facts on the server, before the routes redact facts. It is `null` when any of the four numbers is missing.

- [ ] **Step 1: Write the failing tests**

`ranking.test.ts`: "an approved option carries the quoted subtotal, tax, fees, and total". `GatherBiteResults.test.tsx`: "the review shows subtotal, tax, and total from the quote, labelled as the official Domino's quote".

`normalize.test.ts`: "the no-viable reason is the summary of the first check that did not pass". A rejected journey whose budget check is `FAIL` with summary `The verified total of $63.79 exceeds the $10.00 budget.` gives exactly that string as `noViableReason`, whatever the model wrote. The check order is: menu integrity, dietary, capacity, budget, availability, serviceability. If every check passed, keep the model's reason. This makes the reason deterministic.

- [ ] **Step 2: Implement**

The review shows three lines (`Subtotal`, `Tax`, `Total`) and the label `Official Domino's quote for carryout, checked just now.` Update the demo fixture to carry a `quote`.

- [ ] **Step 3: Write `docs/research/2026-11-10-dominos-live-data.md`**

Sections: endpoints used (profile, menu, price-order); required headers; the request body; the response fields the app reads; what is proven (with the date and the store); what is not proven (delivery quotes, coupons, extra-topping quantities, customized specialty pizzas); the planner input size from Task 10. No address, cookie, or session value.

- [ ] **Step 4: Update the README status section, run the full check, commit, open PR 2**

```bash
git add -A && git commit -m "feat: show the official quote on approved options"
git push -u origin HEAD
gh pr create --base main --title "Make the live Domino's path correct and able to approve" --body "<summary, dietary reviewer result, planner input size, test counts>"
```

Expected: CI passes. **Stop. Ask the owner to approve the merge.**

---

# PR 3: Deploy

Branch: `Yosef-dev116/deploy`, from `main` after PR 2 merges. Tasks 14 and 15 change files. Task 16 changes the Vercel project and needs the owner at each marked step.

### Task 14: Operations document and final README

**Files:**
- Create: `docs/operations.md`
- Modify: `README.md`, `scripts/check-gatherbite-live.ts` (only if its default request or output no longer matches the API)

- [ ] **Step 1: Confirm two Vercel facts in the current Vercel documentation**

(a) A changed environment variable applies only to new deployments. (b) Whether the project's plan includes firewall rate-limit rules at no cost. Write what you found, with the page URLs, in `docs/operations.md`.

- [ ] **Step 2: Write `docs/operations.md`**

Sections: production URL; environment variables (`GROQ_API_KEY`, `GATHERBITE_LIVE_EVALUATION`, and the optional provider and model variables from `src/lib/groq.ts`), by name only; how to pause live evaluation (set the flag to `off`, redeploy, exact commands); how to deploy (merge to `main`); how to roll back (promote the previous deployment, exact command); the live check command `npm run test:live -- --url=<url>`; known limits (carryout only, two stores, stores must be open, Domino's can change its endpoints, no scheduled check).

- [ ] **Step 3: Final README pass**

The status section now says that the live path approves carryout orders. Link the operations and research documents. Every statement matches the code.

- [ ] **Step 4: Full check, commit, push, open PR 3**

**Stop. Ask the owner to approve the merge.**

### Task 15: Function duration

**Files:**
- Modify: the three API route files, only if needed

- [ ] **Step 1: Check the limit**

Read the Vercel function duration guide in `node_modules/next/dist/docs/` and the project's plan default. The app's own deadline is 15 seconds (30 with OpenRouter) in `orchestrator.ts`, and 15 seconds in `prepareCart.ts`.

- [ ] **Step 2: If the plan default is lower than 35 seconds, export `maxDuration = 35` from each of the three routes**

Add a route test that the export equals 35. If the default is already higher, change nothing and write that in `docs/operations.md`.

### Task 16: Connect, configure, verify, promote

No file changes. Each step that changes the Vercel project or production is marked **(owner approval)**.

- [ ] **Step 1: The owner upgrades the Groq account to the Developer tier and sets a spend limit.** Confirm with the owner before you continue.
- [ ] **Step 2 (owner approval): Link and connect.** `vercel link` to `yosefs-projects-ffbb7bee/gatherbite-hackathon-final`, then `vercel git connect`. Production branch: `main`.
- [ ] **Step 3 (owner approval): Environment.** Confirm `GROQ_API_KEY` exists for Production and Preview (`vercel env ls`, names only). Add `GATHERBITE_LIVE_EVALUATION=on` to both.
- [ ] **Step 4: Preview check.** Open a preview deployment of `main`. While store 10950 or 10953 is open, run `npm run test:live -- --url=<preview url>`. Expected: status 200, one approved option, a quoted total. Then load the preview in a browser, enter 4 people, $80, 2 vegetarian, pepperoni, and confirm that an approved option with subtotal, tax, and total appears. Save a screenshot under `.context/`.
- [ ] **Step 5: Negative checks on the preview.** A $10 budget returns no approved option and a reason that names the quoted total. A `delivery` request to the API returns 400 with the carryout-only message. Thirty-one fast requests from one client return 429 on the last.
- [ ] **Step 6 (owner approval): Kill switch test.** Set the flag to `off` for Preview, redeploy the preview, confirm the 503 message and that demo mode works, then set it back to `on`.
- [ ] **Step 7 (owner approval): Production.** Show the owner the preview evidence. After approval, promote to production and add the alias `gatherbite.vercel.app`. If Vercel refuses the alias, keep the current URL and record it in `docs/operations.md`.
- [ ] **Step 8 (owner approval): Firewall.** If Step 1 of Task 14 found a no-cost rate-limit rule, add one for `/api/*`.
- [ ] **Step 9: Production check.** Run the live check and the browser check from Step 4 against the production URL. Save a screenshot.
- [ ] **Step 10 (owner approval): Close PR #1** with a comment that its product commits shipped through PR 1. Do not delete the `Yosef-dev116/spec-kit` branch.
- [ ] **Step 11: Record.** Add one entry to `~/conductor/STARTUP-LOG.md`: the production URL, the date, and what shipped.

---

## Self-review record

- **Spec coverage.** PR 1 section: Tasks 1 to 5. 2a: Task 6. 2b: Task 7. 2c: Tasks 8, 9, 13. 2d: Task 10. 2e: Task 11. 2f: Task 12. 2g: Task 13. 2h: Task 9. PR 3 section: Tasks 14 to 16. "Done when": Task 16 Steps 4, 5, 6, 9, and the tests in Tasks 6, 9, 12.
- **Two additions beyond the spec text**, both flagged for the owner: the guide is returned only on a fresh approval (Task 4), and an evaluation stops before the planner when every store is closed (Task 9).

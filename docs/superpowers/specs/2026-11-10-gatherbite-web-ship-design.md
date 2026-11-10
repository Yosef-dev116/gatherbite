# GatherBite web ship: design

Date: 2026-11-10
Status: approved by the owner on 2026-11-10, with the provider boundary added
Owner: Yosef Mekonnen

This document replaces the August 2026 hackathon design, plan, runbook, and
checklist. Those files are deleted in PR 1.

## 1. Intent

GatherBite is a portfolio piece that real people can use. An organizer near
Charlottetown or Stratford, PEI, enters a group size, a budget, dietary groups,
and pizza preferences. GatherBite returns a Domino's carryout order that
deterministic checks have proven correct, with the official all-in price. The
organizer then places the order on the Domino's site with a step-by-step guide.

Today the deployed app cannot approve any real order. This project makes the
live path work, removes everything that does not ship, and deploys it.

## 2. Goals

1. The live app approves a real carryout order from end to end.
2. The app never approves an order that is wrong for the group. A dietary
   group never gets a pizza that the evidence does not prove compatible.
3. The repository contains only what ships.
4. `main` deploys to Vercel automatically, with a kill switch and rate limits.

## 3. Non-goals for version 1

- Delivery. No address is collected.
- Coupons and deals. Menu prices only.
- Sides, drinks, and half-and-half pizzas. An order is whole pizzas only, as
  the candidate contract already requires.
- Cart automation. The organizer always places the order.
- Other restaurant chains.
- Other Domino's stores. The owner may explore more stores later.
- The iOS product, accounts, payments, sessions, and invitations.
- A second data provider. The provider boundary in PR 2 makes one possible
  later, for example a local restaurant that supplies its own menu.
- A scheduled check (canary or cron job) of the Domino's endpoints.
- A GatherBite MCP server.

## 4. Anti-goals

The project fails, even if it runs, if the app does any of these:

- approves an order when any hard check is `FAIL` or `UNKNOWN`
- states or implies medical allergy safety
- states or implies a Domino's partnership
- places an order, takes payment, or says that a cart is prepared

## 5. Facts checked on 2026-11-10

Each fact was observed by a direct request or a test run on this date.

- **Quote endpoint.** `POST https://order.dominos.ca/power/price-order` returns
  `Order.Amounts` (`Menu`, `Tax`, `Customer`, in CAD) for a carryout order
  when the request has the headers `DPZ-Market: CANADA` and `DPZ-Language: en`.
  Without the market header it fails with `StoreConnectionError`. This is why
  the August research recorded the endpoint as failed.
- The quote prices toppings (plain 12" $16.99, with two toppings $21.49). It
  marks an unknown topping code with `InvalidOptionPartRemoved` and removes it.
- **Live menu shape differs from the test fixtures.**
  - Variants carry the crust in `FlavorCode`. The parser reads `CrustCode`,
    so the crust is null for every live variant.
  - Sauce and cheese are in `Toppings.Pizza` with `Tags.Sauce` or
    `Tags.Cheese`. The checks expect the categories `Sauce` and `Cheese`.
  - The same topping code exists in more than one category. The catalog keeps
    the last one, so pizza cheese `C` resolves to the `Sandwich` category.
  - Topping names differ from the curated table: `Mushroom`, `Onion`,
    `Green Pepper`, `Cheddar*`, `Chicken*`.
- **Specialty pizzas.** Store 10950 lists 17 specialty products with default
  toppings, for example MeatZZa `X=1,C=1.5,P=1,H=1,B=1,S=1`.
- **Dietary table is out of date.** The curated table is from the August 2025
  nutrition guide. The guide PDF now online was created on 2026-10-07. It
  still has an ingredients section and an allergen matrix. Some entries
  changed: the matrix now lists soy as "may contain" for the hand tossed
  crust, and the table in the code says "contains".
  Guide URL: `https://www.dominos.ca/assets/build/market/CA/_en/pdf/Canadian-Nutrition-Guide-Final-Secure.pdf`
- **Model limits.** Groq Developer tier lists `openai/gpt-oss-120b` at 250,000
  tokens per minute, $0.15 input and $0.60 output per million tokens. The free
  tier allows 8,000 tokens per minute. One planner request measured about
  41,500 input tokens in August.
- **Deployment.** The Vercel project `gatherbite-hackathon-final` was last
  deployed on 2026-08-15 by CLI. It is not connected to Git.
- **Tests.** `npm test` passes: 528 tests. `npm ci` fails because the lockfile
  is out of sync.

## 6. Constraints

- Read `node_modules/next/dist/docs/` before writing Next.js code (`AGENTS.md`).
- Every behavior change starts with a failing test.
- Unknown evidence stays `UNKNOWN`. No default, zero, or name guess can turn it
  into a pass.
- The planner never approves. Only the verifier path can approve, and the
  deterministic guard can veto it.
- The app calls Domino's public ordering endpoints with no partnership. Keep
  the request volume low: at most one quote per verified candidate.
- Model cost stays at a few dollars per month.
- The owner approves each merge to `main` and each production deploy.
- Work happens on this branch line. Do not push to or rewrite the
  `Yosef-dev116/spec-kit` branch.

## 7. Design

The work is three pull requests, in this order.

### PR 1: Cut and base

**Base.** Rebase this branch onto commit `0105a88`, which is the product part of PR #1
(privacy and support pages, request body caps, the `/api/*` rate limit, the
Next.js upgrade, and the removal of `/api/build-order`). Do not include commit
`a2b2c70` (tooling files, `my-project/`, `PRODUCT.md`, the iOS spec, the
constitution). The rebase carries commit `d4b7f25` (the default-toppings
dietary fix) and this document.

**Delete.**

- Little Caesars path: `src/lib/agent.ts`, `agent-loop.ts`, `verify.ts`,
  `scoring.ts`, `menu.ts`, `order-input-schema.ts`, `src/data/menu-10088.json`,
  `src/components/OrderResult.tsx`, and their tests.
- Legacy comparison: `src/lib/restaurants/dominosCompare.ts`,
  `src/app/compare-dominos/`, the legacy half of `src/lib/gatherbite.ts`, and
  the legacy helpers in `dominosDietary.ts` (`evaluateDominosDietary`,
  `evaluateDominosDeal`, `isCustomizableToppingDeal`).
- The eve spike: `agent/`, the `eve` dependency, and its scripts.
- Unreachable cart code: the `transferable-browser` and `supported-deep-link`
  executor modes, the browser driver, the cart guard, the cart comparator, and
  the post-execution verification step. Cart preparation becomes: refresh live
  data, verify the selected candidate again, return the guided handoff.
- All files under `docs/` except this design and the new documents below.

**Keep.** The OpenRouter switch, demo mode, the verifier evaluation script, and
the shared types that the kept code uses.

**Also.** Regenerate the lockfile so that `npm ci` passes. Update the
`npm test` chain. Rewrite the README so that every statement matches the code.
Add a GitHub Actions workflow that runs `npm ci`, tests, lint, type check, and
build on each pull request.

### PR 2: Make the live path correct

**2a. Parser matches the live menu.**

- Read the crust from `FlavorCode`.
- Build pizza components only from `Toppings.Pizza`. Set each component's kind
  (sauce, cheese, topping) from its `Tags`.
- Add a test fixture cut from a real menu response. Keep it small, and keep no
  address, header, or session data in it.

**2b. Dietary evidence.**

- Keep the default-toppings rule: each default topping that a line does not
  name is evaluated as present.
- Build the dietary table again from the October 2026 guide (ingredients
  section and allergen matrix). Record the guide's file date and SHA-256 in
  the source comment.
- Match a live name to a table entry only by an explicit alias list. An alias
  is allowed only when the name clearly matches (singular or plural, a
  trailing `*`). Any other name stays `UNKNOWN`.
- Select the crust profile by exact live crust code. An unknown code stays
  `UNKNOWN`.
- A second reviewer checks every entry against the guide text before merge.
  The reviewer is a separate agent that did not write the table. Its findings
  go in the pull request description.
- Do not commit the guide PDF. Record its URL, file date, and hash.
- The UI shows the guide date next to the dietary result.

**2c. Price evidence from the official quote.**

- At verification time, the evidence layer requests a quote for the exact
  candidate. The planner cannot call it and cannot supply price evidence.
- The quote is for the candidate's own store. The planner picks the store, as
  it does today. The store list stays in `SUPPORTED_STORE_IDS` in
  `src/lib/gatherbite/orchestrator.ts`. A closed store fails the existing
  availability check for that candidate only. A candidate at the other store
  can still pass.
- Map `Amounts` to subtotal, tax, fees, and total. Bind the result to the
  candidate manifest with the existing binding function.
- The quote is `KNOWN` only if the response is for the same store, the same
  service method, and the same product codes and quantities, and no product
  has a status item such as `InvalidOptionPartRemoved`. A discount, an
  unexpected status code, a timeout, or an error gives `UNKNOWN`.
- A candidate with null `expectedPricing` makes no price claim. The budget
  check then compares the quoted total with the budget. If the candidate
  states prices, they must still match the quote to the exact cent. A mismatch
  keeps today's result: `FAIL` with `CANDIDATE_PRICE_MISMATCH`. The planner
  may then adapt, inside the three-attempt limit.
- The approved option shows the quoted subtotal, tax, and total.
- Cart preparation requests a new quote and verifies again.

**2d. Planner input.**

- Send the planner only pizza products, their variants, their default
  toppings, and pizza components. Send no deals.
- Target: the first planner step uses fewer than 12,000 input tokens. Measure
  it and record the number. If the input is still too large, send fewer
  variants and record which ones were left out. Never leave out a product's
  default toppings.
- The planner's two tools and its 12-step limit do not change.
- The planner prompt says: carryout only, no deals, prices are set by the
  verifier's quote.

**2e. Carryout only.**

- The form offers carryout only and has no address fields.
- The API rejects `delivery` and `either` with a clear message.
- The privacy page says that no address is collected.

**2f. Kill switch.** An environment flag turns live evaluation off. The API
routes read it on each request and return a calm "live evaluation is paused"
message. Demo mode still works, because it runs in the browser with no API
call. On Vercel, a changed environment variable applies only to a new
deployment, so the switch takes effect after a redeploy. The builder confirms
this in the Vercel documentation and writes the exact steps in
`docs/operations.md`.

**2g. Research note.** Write `docs/research/2026-11-10-dominos-live-data.md`:
the endpoints, the required headers, the response shapes, and what is proven
and what is not.

**2h. Provider boundary.**

- All Domino's network calls (store profile, menu, quote) and all
  Domino's-specific parsing sit behind one provider interface.
- The planner, the evidence checks, the guard, the ranking, and the UI use
  only the normalized data that the interface returns.
- Build one adapter only: Domino's. Do not build a second provider.
- Do not rename the existing candidate and evidence types in version 1. The
  boundary covers data access, not a rename of the codebase.
- Test: the evaluation runs end to end against a fake provider with no
  network call.

### PR 3: Deploy

1. The owner upgrades the Groq account to the Developer tier and sets a spend
   limit.
2. Connect the Vercel project to the GitHub repository. `main` deploys to
   production. Pull requests get preview deployments.
3. Set the environment variables: the Groq key and the kill switch flag.
4. Add the production alias `gatherbite.vercel.app` if it is free. On
   2026-11-10 that address returned `DEPLOYMENT_NOT_FOUND`, so it looks free.
   If Vercel refuses it, keep the current URL. `docs/operations.md` records
   the production URL, and the "done when" checks use that URL.
5. Add a Vercel firewall rate limit for `/api/*` if the plan includes it at no
   cost. The in-app limit stays.
6. Write `docs/operations.md`: environment variables, kill switch, deploy,
   rollback, live check, and known limits.
7. Run the live check on a preview deployment while a store is open.
8. The owner approves. Promote to production. Run the live check again.
9. Close PR #1 with a note that its product commits shipped through PR 1.

**Rollback.** Promote the previous Vercel deployment, or turn the kill switch
on.

## 8. Decisions

### 8.1 Made by the owner

- Web app on Vercel, portfolio piece, for real organizers near Charlottetown
  and Stratford.
- Carryout only, menu prices only, guided handoff only.
- The cuts listed in PR 1, including all old documents.
- Merge the product part of PR #1. Drop its tooling commit.
- Do not ship the August 2025 dietary table. Check it against the current
  guide.
- Unnamed default toppings count as present.
- Groq Developer tier. Keep the OpenRouter switch.
- Git-connected Vercel deploys, a new production alias, no custom domain.
- A kill switch, both rate limits, and live checks with the real key.
- Three pull requests. The owner approves merges and production deploys.
- The Domino's endpoint risk is accepted. The "not affiliated" wording stays.
- A provider boundary goes in. A scheduled canary and a GatherBite MCP server
  stay out.

### 8.2 Made by Claude (owner can change)

- The official quote replaces a calculated price.
- The verifier side requests the quote. Null `expectedPricing` means no claim.
- The API rejects delivery in version 1, not only the form.
- The unreachable cart code is deleted, not kept for later.
- A GitHub Actions workflow runs the checks on pull requests.
- An independent reviewer checks the dietary table.
- The supported store list stays at 10950 and 10953, in one constant.
- The kill switch works through a redeploy, not an instant toggle.
- If the planner input is too large, variants are left out before anything
  else.

## 9. Done when

- On the production URL, with a store open: 4 people, $80, carryout, 2
  vegetarian, pepperoni preference returns an approved option with a quoted
  total. The owner sees it in a browser.
- A candidate that protects a vegetarian group with a meat specialty pizza is
  rejected. A test proves it against the real-menu fixture.
- An over-budget request is rejected with the quoted total in the reason.
- With the kill switch on, the API returns the paused message and demo mode
  works.
- `npm ci`, `npm test`, lint, `npx tsc --noEmit`, and `npm run build` pass
  locally and in the pull request workflow.
- The README and `docs/operations.md` match the deployed behavior.

## 10. Left to the builder

- File and module layout, test names, and the exact fixture contents.
- How to shrink the planner input, within the 12,000 token target.
- The exact quote request shape for each line type, found by direct test.
- The exact wording of UI messages, in the existing voice.
- The order of commits inside each pull request.

## 11. Risks

- **Domino's changes or blocks its endpoints.** The app then returns
  `UNKNOWN` and approves nothing. The kill switch and demo mode remain. No
  scheduled check exists, so the owner learns of a break from a user or from
  a manual live check. `docs/operations.md` gives the command. The provider
  boundary keeps a later change of source to one adapter.
- **The quote fails when a store is closed.** No approval is possible then.
  The UI must say that the store is closed.
- **The new guide has less detail than the old one.** Then more
  configurations stay `UNKNOWN`. That is acceptable. A guess is not.
- **Model output varies.** The deterministic guard stays the final gate. The
  three-attempt limit stays.

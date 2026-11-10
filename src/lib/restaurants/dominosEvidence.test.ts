import assert from "node:assert/strict";
import test from "node:test";

import type {
  CandidatePizza,
  DominosCandidate,
  EvidenceStatus,
  GatherBiteInput,
} from "../gatherbite/contracts";
import type { DominosStoreSnapshot } from "./dominos";
import { buildDominosCatalog } from "./dominosCatalog";
import {
  collectCandidateEvidence,
  type CandidateEvidenceContext,
} from "./dominosEvidence";
import type {
  DominosPriceEvidence,
  DominosServiceabilityResult,
} from "./dominosServiceability";
import { createDominosCandidatePriceBinding } from "./dominosServiceability";

const FETCHED_AT = "2026-08-15T12:00:00.000Z";
const COLLECTED_AT = "2026-08-15T12:01:00.000Z";

function snapshot(): DominosStoreSnapshot {
  return {
    provider: "dominos",
    storeId: "10950",
    address: "386 University Ave, Charlottetown, PE",
    isOpen: true,
    isOnlineNow: true,
    deliveryAvailable: true,
    carryoutAvailable: true,
    deliveryWaitMinutes: { min: 14, max: 24 },
    carryoutWaitMinutes: { min: 9, max: 14 },
    deals: [{
      code: "3021",
      name: "1 Medium 5 Topping Pizzas",
      price: 14.99,
      conditions: "Carryout,Delivery",
      slices: null,
    }],
    products: [{
      id: "S_PIZZA",
      name: "Pizza",
      category: "Pizza",
      toppings: ["Pizza Sauce", "Cheese"],
      defaultToppingCodes: ["X", "C"],
      variantCodes: ["12SCREEN"],
      priceInfoIfAvailable: 14.99,
    }],
    variants: [{
      code: "12SCREEN",
      productCode: "S_PIZZA",
      sizeCode: "12",
      crustCode: "HANDTOSS",
      priceCad: 14.99,
      trustedSlices: 8,
    }],
    toppingOptions: [
      { code: "X", name: "Pizza Sauce", category: "Sauce" },
      { code: "C", name: "Cheese", category: "Cheese" },
      { code: "O", name: "Onions", category: "Pizza" },
      { code: "P", name: "Pepperoni", category: "Pizza" },
      { code: "RANCH", name: "Buttermilk Ranch", category: "Sauce" },
    ],
    fetchedAt: FETCHED_AT,
    status: "ok",
    errors: [],
  };
}

function pizza(overrides: Partial<CandidatePizza> = {}): CandidatePizza {
  return {
    lineId: "protected-1",
    quantity: 1,
    productCode: "S_PIZZA",
    variantCode: "12SCREEN",
    sizeCode: "12",
    crustCode: "HANDTOSS",
    sauceCode: "X",
    cheeseCode: "C",
    toppings: [{ code: "O", quantity: 1 }],
    purpose: "dietary-protected",
    protectsGroupIds: ["no-pork"],
    trustedSlicesPerPizza: 8,
    ...overrides,
  };
}

function candidate(overrides: Partial<DominosCandidate> = {}): DominosCandidate {
  return {
    candidateId: "candidate-1",
    candidateVersion: 1,
    snapshotVersion: `10950:${FETCHED_AT}`,
    storeId: "10950",
    serviceMethod: "carryout",
    dealCodes: [],
    pizzas: [pizza()],
    expectedPricing: {
      subtotalCad: 14.99,
      taxCad: 2.25,
      feesCad: 0,
      totalCad: 17.24,
    },
    ...overrides,
  };
}

function input(overrides: Partial<GatherBiteInput> = {}): GatherBiteInput {
  return {
    attendees: 2,
    budgetCad: 50,
    serviceMethod: "carryout",
    groups: [{ id: "no-pork", people: 1, restrictions: ["noPork"] }],
    pizzaPreferences: [],
    ...overrides,
  };
}

function knownPrice(forCandidate: DominosCandidate): DominosPriceEvidence {
  return {
    status: "KNOWN",
    kind: "TRUSTED_CALCULATION",
    subtotalCad: 14.99,
    taxCad: 2.25,
    feesCad: 0,
    totalCad: 17.24,
    source: "Complete official components and PEI HST",
    observedAt: FETCHED_AT,
    candidateBinding: createDominosCandidatePriceBinding(forCandidate),
  };
}

function carryoutServiceability(): DominosServiceabilityResult {
  return {
    status: "SERVICEABLE",
    applicability: "NOT_REQUIRED",
    storeIds: [],
    observedAt: FETCHED_AT,
    source: "Not applicable to carryout",
    reason: "A delivery address is not required for carryout.",
  };
}

function context(
  mutate?: (value: CandidateEvidenceContext) => CandidateEvidenceContext,
): CandidateEvidenceContext {
  const liveSnapshot = snapshot();
  const proposedCandidate = candidate();
  const value: CandidateEvidenceContext = {
    input: input(),
    candidate: proposedCandidate,
    snapshot: liveSnapshot,
    catalog: buildDominosCatalog(liveSnapshot),
    serviceability: carryoutServiceability(),
    priceEvidence: knownPrice(proposedCandidate),
    collectedAt: COLLECTED_AT,
  };
  return mutate ? mutate(value) : value;
}

function rebuild(value: CandidateEvidenceContext): CandidateEvidenceContext {
  return { ...value, catalog: buildDominosCatalog(value.snapshot) };
}

function replaceCandidate(
  value: CandidateEvidenceContext,
  proposedCandidate: DominosCandidate,
): CandidateEvidenceContext {
  return {
    ...value,
    candidate: proposedCandidate,
    priceEvidence: knownPrice(proposedCandidate),
  };
}

test("a fully grounded candidate returns six independent passing checks", async () => {
  const evidence = await collectCandidateEvidence(context());

  assert.deepEqual(
    Object.fromEntries(Object.entries(evidence.checks).map(([key, check]) => [key, check.status])),
    {
      menuIntegrity: "PASS",
      dietary: "PASS",
      capacity: "PASS",
      budget: "PASS",
      availability: "PASS",
      serviceability: "PASS",
    },
  );
  assert.equal("decision" in evidence, false);
});

test("each hard check can independently prevent a passing evidence bundle", async () => {
  const cases: Array<{
    key: keyof Awaited<ReturnType<typeof collectCandidateEvidence>>["checks"];
    expected: EvidenceStatus;
    make: () => CandidateEvidenceContext;
  }> = [
    {
      key: "menuIntegrity",
      expected: "FAIL",
      make: () => context((value) => replaceCandidate(
        value,
        candidate({ pizzas: [pizza({ productCode: "NOT_LIVE" })] }),
      )),
    },
    {
      key: "dietary",
      expected: "FAIL",
      make: () => context((value) => ({
        ...value,
        input: input({ groups: [{ id: "no-pork", people: 3, restrictions: ["noPork"] }] }),
      })),
    },
    {
      key: "capacity",
      expected: "FAIL",
      make: () => context((value) => ({ ...value, input: input({ attendees: 3 }) })),
    },
    {
      key: "budget",
      expected: "FAIL",
      make: () => context((value) => ({ ...value, input: input({ budgetCad: 10 }) })),
    },
    {
      key: "availability",
      expected: "FAIL",
      make: () => context((value) => rebuild({
        ...value,
        snapshot: { ...value.snapshot, isOpen: false },
      })),
    },
    {
      key: "serviceability",
      expected: "FAIL",
      make: () => context((value) => {
        const deliveryCandidate = candidate({ serviceMethod: "delivery" });
        return {
          ...replaceCandidate(value, deliveryCandidate),
          input: input({
          serviceMethod: "delivery",
          deliveryAddress: {
            street: "10 Test Street",
            city: "Charlottetown",
            province: "PE",
            postalCode: "C1A 1A1",
          },
        }),
          serviceability: {
          status: "NOT_SERVICEABLE",
          applicability: "REQUIRED",
          storeIds: [],
          observedAt: FETCHED_AT,
          source: "Domino's official store-locator flow",
          reason: "No serviceable store was returned.",
          },
        };
      }),
    },
  ];

  for (const scenario of cases) {
    const evidence = await collectCandidateEvidence(scenario.make());
    assert.equal(evidence.checks[scenario.key].status, scenario.expected, scenario.key);
    for (const [key, check] of Object.entries(evidence.checks)) {
      if (key !== scenario.key) assert.equal(check.status, "PASS", `${scenario.key} must not change ${key}`);
    }
  }
});

test("dietary evidence fails closed for MAY_CONTAIN and UNKNOWN crust facts", async () => {
  const mayContain = await collectCandidateEvidence(context((value) => {
    const mayContainCandidate = candidate({
      pizzas: [pizza({
        sauceCode: "RANCH",
        toppings: [],
        protectsGroupIds: ["mustard"],
      })],
    });
    return {
      ...replaceCandidate(value, mayContainCandidate),
      input: input({ groups: [{ id: "mustard", people: 1, restrictions: ["noMustard"] }] }),
    };
  }));
  assert.equal(mayContain.checks.dietary.status, "FAIL");
  assert.match(JSON.stringify(mayContain.checks.dietary.facts), /MAY_CONTAIN/);

  const unknownCrust = await collectCandidateEvidence(context((value) => {
    const unknownCandidate = candidate({
      pizzas: [pizza({ crustCode: "MYSTERY", protectsGroupIds: ["gf"] })],
    });
    const changed = {
      ...value,
      input: input({ groups: [{ id: "gf", people: 1, restrictions: ["glutenFriendly"] }] }),
      candidate: unknownCandidate,
      priceEvidence: knownPrice(unknownCandidate),
      snapshot: {
        ...value.snapshot,
        variants: value.snapshot.variants?.map((variant) => ({ ...variant, crustCode: "MYSTERY" })),
      },
    };
    return rebuild(changed);
  }));
  assert.equal(unknownCrust.checks.menuIntegrity.status, "PASS");
  assert.equal(unknownCrust.checks.dietary.status, "UNKNOWN");
});

test("every claimed protected line must itself be compatible even when another line covers the group", async () => {
  const safe = pizza({ lineId: "safe", quantity: 1 });
  const unsafe = pizza({
    lineId: "unsafe",
    quantity: 1,
    toppings: [{ code: "P", quantity: 1 }],
  });
  const unsafeCandidate = candidate({ pizzas: [safe, unsafe] });
  const unsafeEvidence = await collectCandidateEvidence(context((value) => ({
    ...value,
    candidate: unsafeCandidate,
    priceEvidence: knownPrice(unsafeCandidate),
  })));
  assert.equal(unsafeEvidence.checks.dietary.status, "FAIL");
  assert.match(JSON.stringify(unsafeEvidence.checks.dietary.facts), /CONTAINS/);

  const mysterySnapshot: DominosStoreSnapshot = {
    ...snapshot(),
    variants: [
      ...snapshot().variants!,
      {
        code: "MYSTERY_VARIANT",
        productCode: "S_PIZZA",
        sizeCode: "12",
        crustCode: "MYSTERY",
        priceCad: 14.99,
        trustedSlices: 8,
      },
    ],
    products: snapshot().products.map((product) => ({
      ...product,
      variantCodes: [...product.variantCodes, "MYSTERY_VARIANT"],
    })),
  };
  const safeGf = pizza({
    lineId: "safe-gf",
    variantCode: "GF_VARIANT",
    crustCode: "GLUTENFREE",
    protectsGroupIds: ["gf"],
  });
  const unknownGf = pizza({
    lineId: "unknown-gf",
    variantCode: "MYSTERY_VARIANT",
    crustCode: "MYSTERY",
    protectsGroupIds: ["gf"],
  });
  mysterySnapshot.variants = [
    ...mysterySnapshot.variants!,
    {
      code: "GF_VARIANT",
      productCode: "S_PIZZA",
      sizeCode: "12",
      crustCode: "GLUTENFREE",
      priceCad: 14.99,
      trustedSlices: 8,
    },
  ];
  mysterySnapshot.products = mysterySnapshot.products.map((product) => ({
    ...product,
    variantCodes: [...product.variantCodes, "GF_VARIANT"],
  }));
  const unknownCandidate = candidate({ pizzas: [safeGf, unknownGf] });
  const unknownEvidence = await collectCandidateEvidence({
    ...context(),
    input: input({ groups: [{ id: "gf", people: 1, restrictions: ["glutenFriendly"] }] }),
    candidate: unknownCandidate,
    snapshot: mysterySnapshot,
    catalog: buildDominosCatalog(mysterySnapshot),
    priceEvidence: knownPrice(unknownCandidate),
  });
  assert.equal(unknownEvidence.checks.menuIntegrity.status, "PASS");
  assert.equal(unknownEvidence.checks.dietary.status, "UNKNOWN");
});

test("stale snapshots and incomplete all-in price evidence remain UNKNOWN", async () => {
  const stale = await collectCandidateEvidence(context((value) => ({
    ...value,
    collectedAt: "2026-08-15T12:10:01.000Z",
  })));
  assert.equal(stale.checks.menuIntegrity.status, "UNKNOWN");
  assert.equal(stale.checks.availability.status, "UNKNOWN");

  const unknownFee = await collectCandidateEvidence(context((value) => ({
    ...value,
    priceEvidence: {
      status: "UNKNOWN",
      kind: "UNKNOWN",
      subtotalCad: 14.99,
      taxCad: null,
      feesCad: null,
      totalCad: null,
      source: "Official quote unavailable",
      observedAt: FETCHED_AT,
      reason: "A required fee is unknown.",
    },
  })));
  assert.equal(unknownFee.checks.budget.status, "UNKNOWN");
});

test("stale applicable delivery serviceability cannot pass independently", async () => {
  const deliveryCandidate = candidate({ serviceMethod: "delivery" });
  const evidence = await collectCandidateEvidence(context((value) => ({
    ...value,
    input: input({
      serviceMethod: "delivery",
      deliveryAddress: {
        street: "10 Test Street",
        city: "Charlottetown",
        province: "PE",
        postalCode: "C1A 1A1",
      },
    }),
    candidate: deliveryCandidate,
    priceEvidence: knownPrice(deliveryCandidate),
    serviceability: {
      status: "SERVICEABLE",
      applicability: "REQUIRED",
      storeIds: ["10950"],
      observedAt: "2026-08-15T11:50:00.000Z",
      source: "Domino's official store-locator flow",
      reason: "Serviceable when observed.",
    },
  })));

  assert.equal(evidence.checks.availability.status, "PASS");
  assert.equal(evidence.checks.serviceability.status, "UNKNOWN");
});

test("price evidence is bound to the exact candidate manifest and compared in integer cents", async () => {
  const originalCandidate = candidate();
  const swappedCandidate = candidate({
    candidateId: "candidate-2",
    pizzas: [pizza({ toppings: [{ code: "P", quantity: 1 }] })],
  });
  const swapped = await collectCandidateEvidence(context((value) => ({
    ...value,
    candidate: swappedCandidate,
    priceEvidence: knownPrice(originalCandidate),
  })));
  assert.equal(swapped.checks.budget.status, "FAIL");
  assert.equal(swapped.checks.budget.code, "PRICE_EVIDENCE_MANIFEST_MISMATCH");

  const oneCentDifferent = candidate({
    expectedPricing: {
      subtotalCad: 14.98,
      taxCad: 2.25,
      feesCad: 0,
      totalCad: 17.24,
    },
  });
  const cents = await collectCandidateEvidence(context((value) => ({
    ...value,
    candidate: oneCentDifferent,
    priceEvidence: knownPrice(oneCentDifferent),
  })));
  assert.equal(cents.checks.budget.status, "FAIL");
  assert.equal(cents.checks.budget.code, "CANDIDATE_PRICE_MISMATCH");
});

test("a known deal without proven variant eligibility remains UNKNOWN", async () => {
  const evidence = await collectCandidateEvidence(context((value) => replaceCandidate(
    value,
    candidate({ dealCodes: ["3021"] }),
  )));

  assert.equal(evidence.checks.menuIntegrity.status, "UNKNOWN");
  assert.match(evidence.checks.menuIntegrity.summary, /deal eligibility/i);
});

test("a candidate claiming a live default cheese component is absent is not proven safe by silent omission", async () => {
  // The live product's DefaultToppings ("X=1,C=1") proves cheese ("C") is
  // the store's default for this product. A candidate line can legitimately
  // claim "no cheese" by setting cheeseCode: null, but today checkComponent
  // treats any null component as automatically fine — it never checks
  // whether the live default configuration actually includes that
  // component. This is the bug from Task 19 Fix 2: an unproven omission
  // must surface as UNKNOWN, not be silently treated as proven absence.
  const liveSnapshot: DominosStoreSnapshot = {
    ...snapshot(),
    products: snapshot().products.map((product) => ({
      ...product,
      // Isolate the cheese default only (drop the sauce default "X") so this
      // test exercises exactly one component removal claim at a time.
      defaultToppingCodes: ["C"],
    })),
  };
  const catalog = buildDominosCatalog(liveSnapshot);
  const noCheesePizza = pizza({
    cheeseCode: null,
    toppings: [],
    protectsGroupIds: ["vegan-line"],
  });
  const noCheeseCandidate = candidate({ pizzas: [noCheesePizza] });

  const evidence = await collectCandidateEvidence({
    input: input({ groups: [{ id: "vegan-line", people: 1, restrictions: ["vegan"] }] }),
    candidate: noCheeseCandidate,
    snapshot: liveSnapshot,
    catalog,
    serviceability: carryoutServiceability(),
    priceEvidence: knownPrice(noCheeseCandidate),
    collectedAt: COLLECTED_AT,
  });

  assert.equal(evidence.checks.menuIntegrity.status, "UNKNOWN");
  assert.match(evidence.checks.menuIntegrity.summary, /not proven|removal/i);
});

test("a candidate whose product has no live default for an omitted component still passes menu integrity", async () => {
  // Control case: when the live default configuration does NOT include the
  // omitted component, the null claim is unremarkable and must not be
  // flagged. Only "claims a live default is absent" changes behavior.
  const evidence = await collectCandidateEvidence(context((value) => {
    const sauceOnlyDefaultCandidate = candidate({
      pizzas: [pizza({ cheeseCode: null, toppings: [] })],
    });
    return {
      ...replaceCandidate(value, sauceOnlyDefaultCandidate),
      snapshot: { ...value.snapshot, products: value.snapshot.products.map((p) => ({ ...p, defaultToppingCodes: ["X"] })) },
      catalog: buildDominosCatalog({ ...value.snapshot, products: value.snapshot.products.map((p) => ({ ...p, defaultToppingCodes: ["X"] })) }),
    };
  }));

  assert.equal(evidence.checks.menuIntegrity.status, "PASS");
});

test("a protected line is evaluated with the live default toppings its product ships with", async () => {
  // Live specialty products carry meat in DefaultToppings: store 10950 lists
  // Pepperoni Feast (S_PIZPX) as "X=1,C=1.5,P=1.5". A candidate line can only
  // add toppings, so an empty toppings list does not remove the pepperoni.
  const liveSnapshot: DominosStoreSnapshot = {
    ...snapshot(),
    products: [...snapshot().products, {
      id: "S_PIZPX",
      name: "Pepperoni Feast",
      category: "Pizza",
      toppings: ["Pizza Sauce", "Cheese", "Pepperoni"],
      defaultToppingCodes: ["X", "C", "P"],
      variantCodes: ["12SCPFEAST"],
      priceInfoIfAvailable: 14.99,
    }],
    variants: [...snapshot().variants!, {
      code: "12SCPFEAST",
      productCode: "S_PIZPX",
      sizeCode: "12",
      crustCode: "HANDTOSS",
      priceCad: 14.99,
      trustedSlices: 8,
    }],
  };
  const feastCandidate = candidate({
    pizzas: [pizza({ productCode: "S_PIZPX", variantCode: "12SCPFEAST", toppings: [] })],
  });

  const evidence = await collectCandidateEvidence({
    input: input(),
    candidate: feastCandidate,
    snapshot: liveSnapshot,
    catalog: buildDominosCatalog(liveSnapshot),
    serviceability: carryoutServiceability(),
    priceEvidence: knownPrice(feastCandidate),
    collectedAt: COLLECTED_AT,
  });

  assert.equal(evidence.checks.menuIntegrity.status, "PASS");
  assert.equal(evidence.checks.dietary.status, "FAIL");
  assert.equal(evidence.checks.dietary.code, "CLAIMED_DIETARY_PROTECTION_INCOMPATIBLE");
  assert.match(JSON.stringify(evidence.checks.dietary.facts), /Pepperoni/);
});

test("a rejected evidence promise becomes explicit UNKNOWN without leaking its error", async () => {
  const value = context();
  const productsByCode = new Proxy(value.catalog.productsByCode, {
    get() {
      throw new Error("private-token-that-must-not-leak");
    },
  });
  const evidence = await collectCandidateEvidence({
    ...value,
    catalog: { ...value.catalog, productsByCode },
  });

  assert.equal(evidence.checks.menuIntegrity.status, "UNKNOWN");
  assert.doesNotMatch(JSON.stringify(evidence), /private-token-that-must-not-leak/);
});

test("preferences stay soft and private request fields never enter evidence", async () => {
  const evidence = await collectCandidateEvidence(context((value) => ({
    ...value,
    input: input({
      pizzaPreferences: ["pepperoni"],
      groups: [{
        id: "no-pork",
        people: 1,
        restrictions: ["noPork"],
        notes: "private-note-marker",
      }],
    }),
  })));

  assert.equal(evidence.preference.represented.length, 0);
  assert.equal(evidence.preference.unmet.length, 1);
  assert.equal(Object.values(evidence.checks).every((check) => check.status === "PASS"), true);
  assert.doesNotMatch(JSON.stringify(evidence), /private-note-marker|10 Test Street/);
});

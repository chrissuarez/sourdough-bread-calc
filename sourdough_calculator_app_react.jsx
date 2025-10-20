import React, { useEffect, useMemo, useState } from "react";

// ==========================
// Sourdough Calculator (Single-file React component)
// Uses baker's maths with clear hydration accounting and mix-in handling.
// ==========================

// Starter hydration contribution fractions by type
// Regular: 100% hydration => 50% flour, 50% water
// Stiff: ~50% hydration => ~2/3 flour, ~1/3 water
// Liquid: ~500% hydration => ~1/6 flour, ~5/6 water
const STARTER_FRACTIONS = {
  Regular: { flourFrac: 0.5, waterFrac: 0.5, label: "~100% hydration" },
  Stiff: { flourFrac: 2 / 3, waterFrac: 1 / 3, label: "~50–60% hydration" },
  Liquid: { flourFrac: 1 / 6, waterFrac: 5 / 6, label: "~500% hydration" },
} as const;

// Default recipe presets per spec
const PRESETS = {
  "Simple Flatbread": {
    flourBlend: [{ name: "Bread Flour", pct: 100 }],
    waterPct: 80,
    starterPct: 20,
    saltPct: 2,
    starterType: "Regular" as const,
    notes: "Versatile dough for flatbreads. Works with many flours, including gluten-free.",
  },
  "Rye Bread (Loaf Pan)": {
    flourBlend: [{ name: "Whole Rye Flour", pct: 100 }],
    waterPct: 80,
    starterPct: 20,
    saltPct: 2,
    starterType: "Regular" as const,
    notes: "Use a tin. For freestanding rye, reduce hydration to ~60%.",
  },
  "Freestanding Wheat Sourdough": {
    flourBlend: [
      { name: "Strong/Bread Flour", pct: 80 },
      { name: "Whole-Wheat Flour", pct: 20 },
    ],
    waterPct: 70, // user can slide 60–90 in UI
    starterPct: 10,
    saltPct: 2,
    starterType: "Stiff" as const,
    notes: "Classic country loaf. Adjust water 60–90% based on flour strength.",
  },
} as const;

// Helper to format numbers to neat grams
const g = (n: number) => Math.round(n * 10) / 10; // 0.1 g precision

// Types for mix-ins
type MixInType = "Powder" | "Liquid" | "Small bits" | "Chunks" | "Other";

type MixIn = {
  id: string;
  name: string;
  type: MixInType;
  mode: "pct" | "g"; // whether user enters % of main flour or direct grams
  pct: number; // percentage of main flour
  grams: number; // absolute grams
  note?: string; // optional user notes
};

// Default initial state
const defaultState = {
  mainFlourG: 500, // total main dough flour grams
  breadType: "Freestanding Wheat Sourdough" as keyof typeof PRESETS | "Custom Recipe",
  flourBlend: PRESETS["Freestanding Wheat Sourdough"].flourBlend.map(x => ({ ...x })),
  waterPct: PRESETS["Freestanding Wheat Sourdough"].waterPct,
  starterPct: PRESETS["Freestanding Wheat Sourdough"].starterPct,
  saltPct: PRESETS["Freestanding Wheat Sourdough"].saltPct,
  starterType: PRESETS["Freestanding Wheat Sourdough"].starterType as keyof typeof STARTER_FRACTIONS,
  mixIns: [] as MixIn[],
};

// Small utility to create unique ids for list rows
const uid = () => Math.random().toString(36).slice(2);

export default function SourdoughCalculatorApp() {
  // ===============
  // State management
  // ===============
  const [mainFlourG, setMainFlourG] = useState<number>(defaultState.mainFlourG);
  const [breadType, setBreadType] = useState<keyof typeof PRESETS | "Custom Recipe">(defaultState.breadType);
  const [flourBlend, setFlourBlend] = useState<{ name: string; pct: number }[]>(defaultState.flourBlend);
  const [waterPct, setWaterPct] = useState<number>(defaultState.waterPct);
  const [starterPct, setStarterPct] = useState<number>(defaultState.starterPct);
  const [saltPct, setSaltPct] = useState<number>(defaultState.saltPct);
  const [starterType, setStarterType] = useState<keyof typeof STARTER_FRACTIONS>(defaultState.starterType);
  const [mixIns, setMixIns] = useState<MixIn[]>(defaultState.mixIns);
  const [copied, setCopied] = useState(false); // for copy-to-clipboard feedback

  // =============================
  // Load & persist state to localStorage
  // =============================
  useEffect(() => {
    const raw = localStorage.getItem("sd_calc_state_v1");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.mainFlourG === "number") {
          setMainFlourG(parsed.mainFlourG);
          setBreadType(parsed.breadType);
          setFlourBlend(parsed.flourBlend);
          setWaterPct(parsed.waterPct);
          setStarterPct(parsed.starterPct);
          setSaltPct(parsed.saltPct);
          setStarterType(parsed.starterType);
          setMixIns(parsed.mixIns || []);
        }
      } catch {}
    }
  }, []);

  useEffect(() => {
    const state = { mainFlourG, breadType, flourBlend, waterPct, starterPct, saltPct, starterType, mixIns };
    localStorage.setItem("sd_calc_state_v1", JSON.stringify(state));
  }, [mainFlourG, breadType, flourBlend, waterPct, starterPct, saltPct, starterType, mixIns]);

  // When user selects a preset, apply its default values
  useEffect(() => {
    if (breadType !== "Custom Recipe") {
      const p = PRESETS[breadType];
      setFlourBlend(p.flourBlend.map(x => ({ ...x })));
      setWaterPct(p.waterPct);
      setStarterPct(p.starterPct);
      setSaltPct(p.saltPct);
      setStarterType(p.starterType);
    }
  }, [breadType]);

  // =============================
  // Calculations
  // =============================

  // Normalise flour blend so it always sums to 100% in calculations
  const normalisedBlend = useMemo(() => {
    const sum = flourBlend.reduce((acc, f) => acc + (Number.isFinite(f.pct) ? f.pct : 0), 0);
    if (!sum || sum <= 0) return flourBlend.map(f => ({ ...f }));
    return flourBlend.map(f => ({ ...f, normPct: (f.pct / sum) * 100 })) as (typeof flourBlend[0] & { normPct: number })[];
  }, [flourBlend]);

  // Compute starter contributions based on its type
  const starterWeight = useMemo(() => (starterPct / 100) * mainFlourG, [starterPct, mainFlourG]);
  const starterFlour = useMemo(() => starterWeight * STARTER_FRACTIONS[starterType].flourFrac, [starterWeight, starterType]);
  const starterWater = useMemo(() => starterWeight * STARTER_FRACTIONS[starterType].waterFrac, [starterWeight, starterType]);

  // Resolve mix-ins into gram weights, and track those that affect hydration
  const resolvedMixIns = useMemo(() => {
    return mixIns.map(mi => {
      const grams = mi.mode === "g" ? mi.grams : (mi.pct / 100) * mainFlourG;
      return { ...mi, grams };
    });
  }, [mixIns, mainFlourG]);

  // Sum grams by type for hydration maths
  const powderMixG = useMemo(() => resolvedMixIns.filter(m => m.type === "Powder").reduce((a, b) => a + (b.grams || 0), 0), [resolvedMixIns]);
  const liquidMixG = useMemo(() => resolvedMixIns.filter(m => m.type === "Liquid").reduce((a, b) => a + (b.grams || 0), 0), [resolvedMixIns]);

  // Target liquid equivalent from user water %
  const intendedAddedWater = useMemo(() => (waterPct / 100) * mainFlourG, [waterPct, mainFlourG]);

  // Pure added water is the remaining plain water needed to hit the target liquid equivalent,
  // after subtracting starter water and any liquid mix-ins (oil, butter, milk, purées, juices, eggs, etc.).
  const pureAddedWater = useMemo(
    () => Math.max(0, intendedAddedWater - starterWater - liquidMixG),
    [intendedAddedWater, starterWater, liquidMixG]
  );

  // Salt is straightforward baker's % of main flour
  const saltG = useMemo(() => (saltPct / 100) * mainFlourG, [saltPct, mainFlourG]);

  // Hydration metrics
  const totalFlourG = useMemo(() => mainFlourG + starterFlour + powderMixG, [mainFlourG, starterFlour, powderMixG]);

  // Primary hydration, total water excluding liquid mix-ins, over total flour (main + starter flour + powder mix-ins)
  const primaryHydrationPct = useMemo(() => {
    if (totalFlourG <= 0) return 0;
    return ((pureAddedWater + starterWater) / totalFlourG) * 100;
  }, [pureAddedWater, starterWater, totalFlourG]);

  // Adjusted hydration, includes liquid mix-ins in the water numerator, over total flour
  const adjustedHydrationPct = useMemo(() => {
    if (totalFlourG <= 0) return 0;
    return ((pureAddedWater + starterWater + liquidMixG) / totalFlourG) * 100;
  }, [pureAddedWater, starterWater, liquidMixG, totalFlourG]);

  // Hydration impact diagnostics for powder mix-ins
  // Compare adjusted hydration using a denominator without powders to the current adjusted hydration.
  const POWDER_SHIFT_WARN_PP = 2; // warn when effective hydration drops by more than 2 percentage points
  const waterNumerator = useMemo(() => pureAddedWater + starterWater + liquidMixG, [pureAddedWater, starterWater, liquidMixG]);
  const denomNoPowder = useMemo(() => mainFlourG + starterFlour, [mainFlourG, starterFlour]);
  const adjustedHydrationNoPowderPct = useMemo(() => {
    if (denomNoPowder <= 0) return 0;
    return (waterNumerator / denomNoPowder) * 100;
  }, [waterNumerator, denomNoPowder]);
  const powderHydrationShift = useMemo(() => Math.max(0, adjustedHydrationNoPowderPct - adjustedHydrationPct), [adjustedHydrationNoPowderPct, adjustedHydrationPct]);
  // Approximate extra water to reach the pre-powder hydration percentage on the larger (with-powder) flour base
  const suggestedExtraWaterG = useMemo(() => (totalFlourG > 0 ? (powderHydrationShift / 100) * totalFlourG : 0), [powderHydrationShift, totalFlourG]);

  // Compute flour component grams from blend
  const flourLines = useMemo(() => normalisedBlend.map(f => ({ name: f.name, grams: (f.normPct / 100) * mainFlourG })), [normalisedBlend, mainFlourG]);

  // =============================
  // Advice text based on parameters
  // =============================
  const advice = useMemo(() => {
    const adv: string[] = [];
    const hyd = adjustedHydrationPct;

    // Hydration-based handling
    if (hyd < 60) adv.push("Lower hydration. Dough should be easier to handle. Consider a brief knead and short bulk.");
    else if (hyd < 75) adv.push("Moderate hydration. Use stretch-and-folds during bulk to build gluten. Windowpane test is useful.");
    else adv.push("High hydration. Expect stickiness. Try bassinage, wet hands, and a bench scraper for handling.");

    // Flour blend insights
    const ryePct = normalisedBlend.find(b => /rye/i.test(b.name))?.normPct || 0;
    const wholePct = normalisedBlend.find(b => /(whole[- ]?wheat|wholemeal)/i.test(b.name))?.normPct || 0;

    if (ryePct >= 50) adv.push("High rye. Gluten is minimal, structure comes from pentosans. No kneading needed. Expect a denser crumb.");
    if (wholePct >= 30) adv.push("High whole-wheat. Bran can cut gluten. Allow longer hydration and consider 2–3% higher water if dough feels tight.");

    // Mix-ins guidance
    const hasSeeds = resolvedMixIns.some(m => /seed/i.test(m.name));
    if (hasSeeds) adv.push("Seeds absorb water. Consider a hot soaker and optionally add ~5% extra water relative to seed weight.");

    // Fermentation notes
    adv.push("For fermentation, aim for a slow bulk at cool room temperature. Use an aliquot jar or track pH for consistency. Reduce starter % in warm rooms.");

    // Flavour profile based on starter type
    if (starterType === "Liquid") adv.push("Liquid starter tends to favour lactic acidity, giving milder, dairy-like notes.");
    if (starterType === "Stiff") adv.push("Stiff starter skews yeast-forward, often boosting rise and limiting sharp acidity.");

    // Baking tips
    adv.push("Bake with steam for the first 15–20 minutes for better oven spring. Target an internal temp around 92–96°C for doneness.");

    // Troubleshooting hints
    adv.push("If the loaf is flat, check flour strength, hydration, and fermentation. Sticky dough often means under-developed gluten or over-fermentation.");

    return adv;
  }, [adjustedHydrationPct, normalisedBlend, resolvedMixIns, starterType]);

  // =============================
  // Printable recipe text
  // =============================
  const recipeText = useMemo(() => {
    const lines: string[] = [];
    lines.push(`BREAD TYPE: ${breadType}`);
    lines.push("");
    lines.push(`MAIN DOUGH FLOUR: ${g(mainFlourG)} g`);
    for (const f of flourLines) lines.push(`  • ${f.name}: ${g(f.grams)} g`);
    lines.push("");
    lines.push(`PURE ADDED WATER: ${g(pureAddedWater)} g`);
    lines.push(`  • target liquid eq ${g(intendedAddedWater)} g - starter water ${g(starterWater)} g - liquid mix-ins ${g(liquidMixG)} g`);
    lines.push(`STARTER: ${g(starterWeight)} g (${starterType}, ${STARTER_FRACTIONS[starterType].label})`);
    lines.push(`  • from starter: flour ${g(starterFlour)} g, water ${g(starterWater)} g`);
    lines.push(`SALT: ${g(saltG)} g`);
    if (resolvedMixIns.length) {
      lines.push("");
      lines.push("MIX-INS:");
      resolvedMixIns.forEach(m => lines.push(`  • ${m.name} (${m.type}): ${g(m.grams)} g`));
    }
    lines.push("");
    lines.push("SUMMARY:");
    lines.push(`  • Primary hydration (excl. liquid mix-ins): ${g(primaryHydrationPct)} %`);
    lines.push(`  • Adjusted hydration (incl. liquid mix-ins): ${g(adjustedHydrationPct)} %`);
    if (powderHydrationShift > POWDER_SHIFT_WARN_PP) {
      lines.push(`  • Powder mix-ins lowered effective hydration by ${g(powderHydrationShift)} pp. Approx extra water to match pre-powder hydration: ${g(suggestedExtraWaterG)} g`);
    }
    lines.push(`  • Starter type: ${starterType} (${STARTER_FRACTIONS[starterType].label})`);
    return lines.join("\n");
  }, [breadType, mainFlourG, flourLines, pureAddedWater, starterWeight, starterType, starterFlour, starterWater, saltG, resolvedMixIns, primaryHydrationPct, adjustedHydrationPct, powderHydrationShift, suggestedExtraWaterG, intendedAddedWater, liquidMixG]);

  // =============================
  // Actions
  // =============================
  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(recipeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // swallow
    }
  };

  const resetAll = () => {
    setMainFlourG(500);
    setBreadType("Freestanding Wheat Sourdough");
    const p = PRESETS["Freestanding Wheat Sourdough"];
    setFlourBlend(p.flourBlend.map(x => ({ ...x })));
    setWaterPct(p.waterPct);
    setStarterPct(p.starterPct);
    setSaltPct(p.saltPct);
    setStarterType(p.starterType);
    setMixIns([]);
  };

  const addMixIn = (preset?: Partial<MixIn>) => {
    setMixIns(v => [
      ...v,
      {
        id: uid(),
        name: preset?.name || "Seeds (e.g., sunflower)",
        type: (preset?.type as MixInType) || "Small bits",
        mode: preset?.mode || "pct",
        pct: preset?.pct ?? 10,
        grams: preset?.grams ?? 0,
        note: preset?.note || "",
      },
    ]);
  };

  const removeMixIn = (id: string) => setMixIns(v => v.filter(m => m.id !== id));
  const updateMixIn = (id: string, patch: Partial<MixIn>) => setMixIns(v => v.map(m => (m.id === id ? { ...m, ...patch } : m)));

  // =============================
  // Developer tests (console-only)
  // =============================
  useEffect(() => {
    function approxEqual(a: number, b: number, tol = 0.2) { return Math.abs(a - b) <= tol; }

    // Test 5: With liquid mix-ins, adjusted > primary
    (function test5() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterFlour = starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // 50 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // 50 g
      const liquidMix = 100; const target = (waterPct / 100) * F; // 700 g
      const pure = Math.max(0, target - starterWater - liquidMix); // 550 g
      const totalFlour = F + starterFlour; // 1050 g
      const primary = ((pure + starterWater) / totalFlour) * 100; // ~57.1%
      const adjusted = ((pure + starterWater + liquidMix) / totalFlour) * 100; // ~66.7%
      console.assert(approxEqual(primary, 57.1), "Test5 primary hydration");
      console.assert(approxEqual(adjusted, 66.7), "Test5 adjusted hydration");
    })();

    // Test 6: No liquid mix-ins, primary == adjusted
    (function test6() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterFlour = starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // 50 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // 50 g
      const liquidMix = 0; const target = (waterPct / 100) * F; // 700 g
      const pure = Math.max(0, target - starterWater - liquidMix); // 650 g
      const totalFlour = F + starterFlour; // 1050 g
      const primary = ((pure + starterWater) / totalFlour) * 100; // ~66.7%
      const adjusted = ((pure + starterWater + liquidMix) / totalFlour) * 100; // ~66.7%
      console.assert(approxEqual(primary, 66.7), "Test6 primary hydration");
      console.assert(approxEqual(adjusted, 66.7), "Test6 adjusted hydration");
    })();
  }, []);

  useEffect(() => {
    function approxEqual(a: number, b: number, tol = 0.2) { return Math.abs(a - b) <= tol; }

    // Test 1: 1000 g flour, 70% water eq, 10% regular starter, no liquid mix-ins
    (function test1() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // 50 g
      const liquidMix = 0; const target = (waterPct / 100) * F; // 700 g
      const pure = Math.max(0, target - starterWater - liquidMix); // 650 g
      const flourDen = F + starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // 1050 g
      const hydration = ((pure + starterWater + liquidMix) / flourDen) * 100; // ~66.7%
      console.assert(approxEqual(pure, 650), "Test1 pure water");
      console.assert(approxEqual(hydration, 66.7), "Test1 hydration");
    })();

    // Test 2: Same but 100 g liquid mix-in
    (function test2() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // 50 g
      const liquidMix = 100; const target = (waterPct / 100) * F; // 700 g
      const pure = Math.max(0, target - starterWater - liquidMix); // 550 g
      const flourDen = F + starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // 1050 g
      const hydration = ((pure + starterWater + liquidMix) / flourDen) * 100; // ~66.7%
      console.assert(approxEqual(pure, 550), "Test2 pure water");
      console.assert(approxEqual(hydration, 66.7), "Test2 hydration");
    })();

    // Test 3: Stiff starter 10%, 70% water eq, no liquids
    (function test3() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Stiff" as const;
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // ~33.33 g
      const liquidMix = 0; const target = (waterPct / 100) * F; // 700 g
      const pure = Math.max(0, target - starterWater - liquidMix); // ~666.67 g
      const flourDen = F + starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // ~1066.67 g
      const hydration = ((pure + starterWater + liquidMix) / flourDen) * 100; // ~65.6%
      console.assert(approxEqual(pure, 666.7), "Test3 pure water");
      console.assert(approxEqual(hydration, 65.6), "Test3 hydration");
    })();

    // Test 4: Liquids exceed target, pure water should clamp to 0
    (function test4() {
      const F = 1000, waterPct = 5, starterPct = 10; const starterType = "Regular" as const; // target 50 g
      const starterWeight = (starterPct / 100) * F; // 100 g
      const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac; // 50 g
      const liquidMix = 80; const target = (waterPct / 100) * F; // 50 g
      const pure = Math.max(0, target - starterWater - liquidMix); // 0 g (clamped)
      console.assert(approxEqual(pure, 0), "Test4 pure water clamp");
      const flourDen = F + starterWeight * STARTER_FRACTIONS[starterType].flourFrac; // 1050 g
      const hydration = ((pure + starterWater + liquidMix) / flourDen) * 100; // ~12.4%
      console.assert(approxEqual(hydration, 12.4, 0.3), "Test4 hydration");
    })();

    // Test 7: Powder mix-ins create >2 pp hydration drop and suggestedExtraWaterG positive
    (function test7() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; const starterFlour = starterWeight * STARTER_FRACTIONS[starterType].flourFrac; const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac;
      const powderMix = 200; const target = (waterPct / 100) * F; const liquidMix = 0;
      const pure = Math.max(0, target - starterWater - liquidMix); const waterNum = pure + starterWater + liquidMix; // 700 g
      const denomNoPowder = F + starterFlour; const withPowderDen = denomNoPowder + powderMix;
      const noPowHyd = (waterNum / denomNoPowder) * 100; const withPowHyd = (waterNum / withPowderDen) * 100; const shift = noPowHyd - withPowHyd;
      console.assert(shift > 2, "Test7 shift > 2pp");
      const suggested = (shift / 100) * withPowderDen; console.assert(suggested > 100 && suggested < 150, "Test7 suggested water approx 133g");
    })();

    // Test 8: Small powder mix-ins keep shift ≤2 pp
    (function test8() {
      const F = 1000, waterPct = 70, starterPct = 10; const starterType = "Regular" as const;
      const starterWeight = (starterPct / 100) * F; const starterFlour = starterWeight * STARTER_FRACTIONS[starterType].flourFrac; const starterWater = starterWeight * STARTER_FRACTIONS[starterType].waterFrac;
      const powderMix = 10; const target = (waterPct / 100) * F; const liquidMix = 0;
      const pure = Math.max(0, target - starterWater - liquidMix); const waterNum = pure + starterWater + liquidMix;
      const denomNoPowder = F + starterFlour; const withPowderDen = denomNoPowder + powderMix;
      const noPowHyd = (waterNum / denomNoPowder) * 100; const withPowHyd = (waterNum / withPowderDen) * 100; const shift = noPowHyd - withPowHyd;
      console.assert(shift <= 2, "Test8 shift ≤ 2pp");
    })();
  }, []);

  // =============================
  // UI
  // =============================
  const labelCls = "text-sm font-medium text-gray-700";
  const inputCls =
    "mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl p-4 sm:p-8">
        {/* Header */}
        <header className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Sourdough Calculator Assistant</h1>
          <div className="flex gap-2">
            <button
              onClick={resetAll}
              className="rounded-2xl border border-slate-300 px-4 py-2 text-sm shadow hover:bg-white active:scale-[0.98]"
              title="Reset to defaults"
            >
              Reset
            </button>
            <button
              onClick={copyToClipboard}
              className="rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow hover:bg-indigo-500 active:scale-[0.98]"
            >
              {copied ? "Copied" : "Copy Recipe"}
            </button>
          </div>
        </header>

        {/* Card: Inputs */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left column: core inputs */}
          <section className="lg:col-span-2 rounded-3xl bg-white p-4 sm:p-6 shadow">
            <h2 className="mb-4 text-lg font-semibold">Inputs</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Main flour grams */}
              <div>
                <label className={labelCls}>Main dough flour (g)</label>
                <input
                  className={inputCls}
                  type="number"
                  min={1}
                  step={1}
                  value={mainFlourG}
                  onChange={e => setMainFlourG(Math.max(0, Number(e.target.value)))}
                />
              </div>

              {/* Bread type */}
              <div>
                <label className={labelCls}>Bread type / base</label>
                <select
                  className={inputCls}
                  value={breadType}
                  onChange={e => setBreadType(e.target.value as any)}
                >
                  {Object.keys(PRESETS).map(key => (
                    <option key={key} value={key}>
                      {key}
                    </option>
                  ))}
                  <option value="Custom Recipe">Custom Recipe</option>
                </select>
                {breadType !== "Custom Recipe" && (
                  <p className="mt-1 text-xs text-slate-500">{PRESETS[breadType].notes}</p>
                )}
              </div>

              {/* Water % (with helpful range note for wheat preset) */}
              <div>
                <label className={labelCls}>Water % (total liquid equivalent of main flour)</label>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={200}
                  step={1}
                  value={waterPct}
                  onChange={e => setWaterPct(Number(e.target.value))}
                />
                {breadType === "Freestanding Wheat Sourdough" && (
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="range"
                      min={60}
                      max={90}
                      step={1}
                      value={waterPct}
                      onChange={e => setWaterPct(Number(e.target.value))}
                      className="w-full"
                    />
                    <span className="text-xs text-slate-500">{waterPct}%</span>
                  </div>
                )}
              </div>

              {/* Starter % */}
              <div>
                <label className={labelCls}>Starter % (of main flour)</label>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={100}
                  step={0.5}
                  value={starterPct}
                  onChange={e => setStarterPct(Number(e.target.value))}
                />
              </div>

              {/* Starter type */}
              <div>
                <label className={labelCls}>Starter type</label>
                <select
                  className={inputCls}
                  value={starterType}
                  onChange={e => setStarterType(e.target.value as any)}
                >
                  {Object.keys(STARTER_FRACTIONS).map(k => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">{STARTER_FRACTIONS[starterType].label}</p>
              </div>

              {/* Salt % */}
              <div>
                <label className={labelCls}>Salt % (of main flour)</label>
                <input
                  className={inputCls}
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  value={saltPct}
                  onChange={e => setSaltPct(Number(e.target.value))}
                />
              </div>
            </div>

            {/* Flour blend editor */}
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-base font-semibold">Flour blend (must sum to ~100%)</h3>
                <button
                  onClick={() => setFlourBlend(v => [...v, { name: "Flour", pct: 0 }])}
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs shadow hover:bg-white"
                >
                  Add flour
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {flourBlend.map((f, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-2">
                    <input
                      className={`col-span-7 ${inputCls}`}
                      value={f.name}
                      onChange={e => setFlourBlend(v => v.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))}
                    />
                    <input
                      className={`col-span-3 ${inputCls}`}
                      type="number"
                      min={0}
                      step={0.5}
                      value={f.pct}
                      onChange={e => setFlourBlend(v => v.map((x, i) => (i === idx ? { ...x, pct: Number(e.target.value) } : x)))}
                    />
                    <div className="col-span-1 text-sm text-slate-500">%</div>
                    <button
                      onClick={() => setFlourBlend(v => v.filter((_, i) => i !== idx))}
                      className="col-span-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      title="Remove"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
              {/* Sum indicator and normalised hint */}
              <BlendHealth blend={flourBlend} />
            </div>

            {/* Mix-ins */}
            <div className="mt-8">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-base font-semibold">Mix-ins (optional)</h3>
                <div className="flex gap-2">
                  <button
                    onClick={() => addMixIn({ name: "Toasted Seeds", type: "Small bits", mode: "pct", pct: 10 })}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs shadow hover:bg-white"
                  >
                    + Seeds example
                  </button>
                  <button
                    onClick={() => addMixIn({ name: "Rye Flour", type: "Powder", mode: "pct", pct: 10 })}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs shadow hover:bg-white"
                  >
                    + Powder example
                  </button>
                  <button
                    onClick={() => addMixIn({ name: "Milk", type: "Liquid", mode: "pct", pct: 10 })}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs shadow hover:bg-white"
                  >
                    + Liquid example
                  </button>
                  <button
                    onClick={() => addMixIn()}
                    className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs shadow hover:bg-white"
                  >
                    + Custom
                  </button>
                </div>
              </div>

              <p className="text-xs text-slate-600 mb-3">Examples include. Flours (rye, whole-wheat, semolina, cocoa), Liquids (beer, milk, purées, juices, eggs, oil, butter). Liquids count directly toward total liquid and reduce the pure water the app adds. Dry absorbent add-ins like seeds often need a small extra water or a hot soaker to maintain consistency.</p>

              {mixIns.length === 0 ? (
                <p className="text-sm text-slate-500">No mix-ins added yet.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {mixIns.map(mi => (
                    <div key={mi.id} className="rounded-2xl border border-slate-200 p-3">
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          className={`col-span-5 ${inputCls}`}
                          value={mi.name}
                          onChange={e => updateMixIn(mi.id, { name: e.target.value })}
                        />
                        <select
                          className={`col-span-3 ${inputCls}`}
                          value={mi.type}
                          onChange={e => updateMixIn(mi.id, { type: e.target.value as MixInType })}
                        >
                          {(["Powder", "Liquid", "Small bits", "Chunks", "Other"] as MixInType[]).map(t => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>

                        <select
                          className={`col-span-2 ${inputCls}`}
                          value={mi.mode}
                          onChange={e => updateMixIn(mi.id, { mode: e.target.value as "pct" | "g" })}
                        >
                          <option value="pct">% of main flour</option>
                          <option value="g">grams</option>
                        </select>

                        {mi.mode === "pct" ? (
                          <div className="col-span-2 flex items-center gap-1">
                            <input
                              className={`${inputCls}`}
                              type="number"
                              min={0}
                              step={0.5}
                              value={mi.pct}
                              onChange={e => updateMixIn(mi.id, { pct: Number(e.target.value) })}
                            />
                            <span className="text-sm text-slate-500">%</span>
                          </div>
                        ) : (
                          <div className="col-span-2 flex items-center gap-1">
                            <input
                              className={`${inputCls}`}
                              type="number"
                              min={0}
                              step={1}
                              value={mi.grams}
                              onChange={e => updateMixIn(mi.id, { grams: Number(e.target.value) })}
                            />
                            <span className="text-sm text-slate-500">g</span>
                          </div>
                        )}

                        <button
                          onClick={() => removeMixIn(mi.id)}
                          className="col-span-12 sm:col-span-1 rounded-xl border border-rose-200 px-3 py-2 text-sm text-rose-700 hover:bg-rose-50"
                          title="Remove mix-in"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="mt-2">
                        <input
                          placeholder="Optional note..."
                          className={`${inputCls}`}
                          value={mi.note || ""}
                          onChange={e => updateMixIn(mi.id, { note: e.target.value })}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right column: live calculations */}
          <aside className="rounded-3xl bg-white p-4 sm:p-6 shadow">
            <h2 className="mb-4 text-lg font-semibold">Calculated Recipe</h2>

            <div className="space-y-4 text-sm">
              <div>
                <div className="mb-1 font-semibold">Main dough flour</div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between"><span>Total</span><span>{g(mainFlourG)} g</span></div>
                  {flourLines.map((f, i) => (
                    <div key={i} className="flex items-center justify-between text-slate-700">
                      <span>• {f.name}</span>
                      <span>{g(f.grams)} g</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 font-semibold">Water</div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between"><span>Pure added water</span><span>{g(pureAddedWater)} g</span></div>
                  <div className="mt-1 text-xs text-slate-500">Target liquid equivalent {g(intendedAddedWater)} g minus starter water {g(starterWater)} g minus liquid mix-ins {g(liquidMixG)} g</div>
                </div>
              </div>

              <div>
                <div className="mb-1 font-semibold">Sourdough starter</div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between"><span>Starter ({starterType})</span><span>{g(starterWeight)} g</span></div>
                  <div className="flex items-center justify-between text-slate-700"><span>• flour from starter</span><span>{g(starterFlour)} g</span></div>
                  <div className="flex items-center justify-between text-slate-700"><span>• water from starter</span><span>{g(starterWater)} g</span></div>
                  <div className="mt-1 text-xs text-slate-500">{STARTER_FRACTIONS[starterType].label}</div>
                </div>
              </div>

              <div>
                <div className="mb-1 font-semibold">Salt</div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="flex items-center justify-between"><span>Salt</span><span>{g(saltG)} g</span></div>
                </div>
              </div>

              {resolvedMixIns.length > 0 && (
                <div>
                  <div className="mb-1 font-semibold">Mix-ins</div>
                  <div className="rounded-xl bg-slate-50 p-3 space-y-1">
                    {resolvedMixIns.map(mi => (
                      <div key={mi.id} className="flex items-center justify-between">
                        <span>• {mi.name} <span className="text-xs text-slate-500">({mi.type})</span></span>
                        <span>{g(mi.grams)} g</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1 font-semibold">Summary</div>
                <div className="rounded-xl bg-indigo-50 p-3">
                  <div className="flex items-center justify-between font-medium"><span>Primary hydration</span><span>{g(primaryHydrationPct)} %</span></div>
                  <div className="flex items-center justify-between"><span>Adjusted hydration</span><span>{g(adjustedHydrationPct)} %</span></div>
                  <div className="mt-1 text-xs text-slate-600">Primary excludes liquid mix-ins, adjusted includes them. Both divide by total flour, including starter flour and powder mix-ins.</div>
                  {powderHydrationShift > POWDER_SHIFT_WARN_PP && (
                    <div className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-800">
                      Powder mix-ins lowered effective hydration by {g(powderHydrationShift)} pp. Consider adding ~{g(suggestedExtraWaterG)} g extra water, or reduce powders.
                    </div>
                  )}
                  <div className="flex items-center justify-between text-slate-700 mt-1"><span>Starter type</span><span>{starterType} ({STARTER_FRACTIONS[starterType].label})</span></div>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Advice section */}
        <section className="mt-6 rounded-3xl bg-white p-4 sm:p-6 shadow">
          <h2 className="mb-3 text-lg font-semibold">Key considerations and advice</h2>
          <ul className="list-disc space-y-2 pl-6 text-sm text-slate-800">
            {advice.map((a, i) => (
              <li key={i}>{a}</li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Dough behaviour varies with flour strength, temperature, and fermentation time. Adjust water and starter
            percentages to suit your flour and environment.
          </p>
        </section>

        {/* Exportable recipe text */}
        <section className="mt-6 rounded-3xl bg-white p-4 sm:p-6 shadow">
          <h2 className="mb-3 text-lg font-semibold">Recipe, printable</h2>
          <pre className="whitespace-pre-wrap rounded-2xl bg-slate-50 p-4 text-xs leading-relaxed">{recipeText}</pre>
        </section>

        {/* Footer */}
        <footer className="mt-8 flex flex-col items-start gap-2 pb-12 text-xs text-slate-500">
          <div>
            Tip. For consistency, consider an aliquot jar for bulk rise tracking or a pH meter. Aim for steam during the
            first 15–20 minutes of baking. Internal temp around 92–96°C usually indicates doneness for lean loaves.
          </div>
          <div>Built with baker's maths. All percentages reference your main dough flour input.</div>
        </footer>
      </div>
    </div>
  );
}

// Small helper component to show blend sum and normalisation hint
function BlendHealth({ blend }: { blend: { pct: number }[] }) {
  const sum = blend.reduce((a, b) => a + (Number.isFinite(b.pct) ? b.pct : 0), 0);
  const diff = Math.round((sum - 100) * 10) / 10;
  const ok = Math.abs(diff) < 0.5;
  return (
    <div className={`mt-2 text-xs ${ok ? "text-emerald-700" : "text-amber-700"}`}>
      Sum of blend. <span className="font-semibold">{Math.round(sum * 10) / 10}%</span>{" "}
      {ok ? "Looks good." : `Will be auto-normalised in calculations (±${diff}%).`}
    </div>
  );
}

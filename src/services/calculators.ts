import { SA_MUNICIPAL_TARIFFS } from '../data/saMunicipalTariffs';
import { GROCERY_RETAILERS, RETAILERS } from '../data/saStaples';
import type {
  BasketItem,
  BasketOptimizationResult,
  ElectricityPurchaseLog,
  ElectricitySimulationResult,
  GroceryRetailerId,
  MunicipalityTariff,
  PriceHistoryEntry,
  ScannedReceiptItem,
  ShrinkflationAlert,
  SplitBasketItemAllocation,
  StapleItem,
  StoreBasketBreakdown,
  TariffBlock,
  UserSettings,
} from '../types';
import { formatZar } from '../utils/formatters';

export function computeRoundTripPetrolCost(
  oneWayDistanceKm: number,
  consumptionLPer100Km: number,
  petrolPricePerL: number
): number {
  const safeDist = Math.max(0, oneWayDistanceKm);
  const roundTripKm = safeDist * 2;
  const litresUsed = roundTripKm * (Math.max(0.5, consumptionLPer100Km) / 100);
  return Math.round(litresUsed * Math.max(0, petrolPricePerL) * 100) / 100;
}

export function getEffectiveItemPrice(
  staple: StapleItem,
  retailerId: GroceryRetailerId,
  hasLoyaltyCard: boolean
): { shelf: number; effective: number; loyaltyDiscount: number } {
  const pricePoint = staple.prices[retailerId];
  const shelf = pricePoint.shelfPrice;
  const effective =
    hasLoyaltyCard && typeof pricePoint.loyaltyPrice === 'number'
      ? Math.min(shelf, pricePoint.loyaltyPrice)
      : shelf;
  return {
    shelf,
    effective,
    loyaltyDiscount: Math.max(0, shelf - effective),
  };
}

export function optimizeBasketOffline(
  basket: BasketItem[],
  allStaples: StapleItem[],
  settings: UserSettings
): BasketOptimizationResult {
  const stapleMap = new Map(allStaples.map((s) => [s.id, s]));
  const activeBasket = basket.filter((b) => b.quantity > 0);

  const storeBreakdowns: StoreBasketBreakdown[] = GROCERY_RETAILERS.map((retailerId) => {
    const info = RETAILERS[retailerId];
    const hasLoyaltyCard = settings.activeLoyaltyPrograms.includes(retailerId);
    const distanceKm = settings.storeDistancesKm[retailerId] ?? info.defaultDistanceKm;

    let shelfTotal = 0;
    let effectiveGroceryTotal = 0;

    for (const line of activeBasket) {
      const staple = stapleMap.get(line.stapleId);
      if (!staple) continue;
      const pricing = getEffectiveItemPrice(staple, retailerId, hasLoyaltyCard);
      shelfTotal += pricing.shelf * line.quantity;
      effectiveGroceryTotal += pricing.effective * line.quantity;
    }

    const roundTripPetrolCost =
      activeBasket.length > 0
        ? computeRoundTripPetrolCost(
            distanceKm,
            settings.fuelConsumptionLPer100Km,
            settings.petrolPriceZarPerL
          )
        : 0;

    return {
      retailerId,
      retailerName: info.name,
      loyaltyProgramName: info.loyaltyProgramName,
      hasLoyaltyCard,
      shelfTotal: Math.round(shelfTotal * 100) / 100,
      loyaltySavings: Math.round((shelfTotal - effectiveGroceryTotal) * 100) / 100,
      effectiveGroceryTotal: Math.round(effectiveGroceryTotal * 100) / 100,
      distanceKm,
      roundTripPetrolCost,
      netTotalWithPetrol: Math.round((effectiveGroceryTotal + roundTripPetrolCost) * 100) / 100,
    };
  }).sort((a, b) => a.netTotalWithPetrol - b.netTotalWithPetrol);

  const singleStoreWinner = storeBreakdowns[0];
  const singleStoreRunnerUp = storeBreakdowns[1] ?? storeBreakdowns[0];

  // Evaluate all pairs of stores for split-basket arbitrage
  let bestPair = {
    primary: singleStoreWinner.retailerId,
    secondary: singleStoreRunnerUp.retailerId,
    groceryTotal: singleStoreWinner.effectiveGroceryTotal,
    extraPetrol: 0,
    netSavingsVsWinner: 0,
    allocations: [] as SplitBasketItemAllocation[],
  };

  if (activeBasket.length > 1) {
    for (let i = 0; i < GROCERY_RETAILERS.length; i++) {
      for (let j = i + 1; j < GROCERY_RETAILERS.length; j++) {
        const storeA = GROCERY_RETAILERS[i];
        const storeB = GROCERY_RETAILERS[j];
        const hasCardA = settings.activeLoyaltyPrograms.includes(storeA);
        const hasCardB = settings.activeLoyaltyPrograms.includes(storeB);

        let pairGroceryTotal = 0;
        const allocations: SplitBasketItemAllocation[] = [];

        for (const line of activeBasket) {
          const staple = stapleMap.get(line.stapleId);
          if (!staple) continue;
          const pA = getEffectiveItemPrice(staple, storeA, hasCardA).effective;
          const pB = getEffectiveItemPrice(staple, storeB, hasCardB).effective;
          const chosenStore = pA <= pB ? storeA : storeB;
          const chosenPrice = Math.min(pA, pB);
          pairGroceryTotal += chosenPrice * line.quantity;
          allocations.push({
            itemName: line.name,
            quantity: line.quantity,
            retailerId: chosenStore,
            unitPrice: chosenPrice,
            lineTotal: Math.round(chosenPrice * line.quantity * 100) / 100,
          });
        }

        const usedStores = new Set(allocations.map((a) => a.retailerId));
        if (usedStores.size < 2) continue;

        const breakdownA = storeBreakdowns.find((b) => b.retailerId === storeA)!;
        const breakdownB = storeBreakdowns.find((b) => b.retailerId === storeB)!;

        // Extra fuel estimate: 75% of second store round-trip (realistic detour/second trip)
        const maxTrip = Math.max(
          breakdownA.roundTripPetrolCost,
          breakdownB.roundTripPetrolCost
        );
        const minTrip = Math.min(
          breakdownA.roundTripPetrolCost,
          breakdownB.roundTripPetrolCost
        );
        const combinedPetrol = Math.round((maxTrip + minTrip * 0.75) * 100) / 100;
        const netSplitTotal = pairGroceryTotal + combinedPetrol;
        const netSavingsVsWinner =
          Math.round((singleStoreWinner.netTotalWithPetrol - netSplitTotal) * 100) / 100;

        if (netSavingsVsWinner > bestPair.netSavingsVsWinner) {
          bestPair = {
            primary: storeA,
            secondary: storeB,
            groceryTotal: Math.round(pairGroceryTotal * 100) / 100,
            extraPetrol:
              Math.round((combinedPetrol - singleStoreWinner.roundTripPetrolCost) * 100) / 100,
            netSavingsVsWinner,
            allocations,
          };
        }
      }
    }
  }

  const grossSavings =
    Math.round(
      (singleStoreWinner.effectiveGroceryTotal - bestPair.groceryTotal) * 100
    ) / 100;

  const worthSplitting = bestPair.netSavingsVsWinner > 10;

  let verdictTitle = `Shop at ${singleStoreWinner.retailerName}`;
  let verdictDetail =
    activeBasket.length === 0
      ? 'Add grocery staples to calculate your cheapest South African store after petrol.'
      : `Lowest total after ${formatZar(singleStoreWinner.roundTripPetrolCost)} round-trip fuel (${singleStoreWinner.distanceKm} km).`;

  if (activeBasket.length > 0 && bestPair.allocations.length > 0) {
    const primaryName = RETAILERS[bestPair.primary].shortName;
    const secondaryName = RETAILERS[bestPair.secondary].shortName;

    if (worthSplitting) {
      verdictTitle = `Split between ${primaryName} & ${secondaryName}`;
      verdictDetail = `Saves ${formatZar(grossSavings)} on groceries, leaving ${formatZar(
        bestPair.netSavingsVsWinner
      )} net profit even after ${formatZar(Math.max(0, bestPair.extraPetrol))} extra fuel.`;
    } else if (grossSavings > 0) {
      const fuelLoss = Math.abs(bestPair.netSavingsVsWinner);
      verdictTitle = `Stay at ${singleStoreWinner.retailerName} — skip the split`;
      verdictDetail = `Splitting with ${secondaryName} saves ${formatZar(
        grossSavings
      )} at the till, but driving burns ${formatZar(
        grossSavings + fuelLoss
      )} in extra petrol (net loss of ${formatZar(fuelLoss)}).`;
    } else {
      const gap = Math.round(
        (singleStoreRunnerUp.netTotalWithPetrol - singleStoreWinner.netTotalWithPetrol) * 100
      ) / 100;
      verdictTitle = `${singleStoreWinner.retailerName} wins by ${formatZar(gap)}`;
      verdictDetail = `Beats ${singleStoreRunnerUp.retailerName} including ${formatZar(
        singleStoreWinner.roundTripPetrolCost
      )} round-trip petrol and active loyalty discounts.`;
    }
  }

  return {
    storeBreakdowns,
    singleStoreWinner,
    singleStoreRunnerUp,
    splitStrategy: {
      primaryStore: bestPair.primary,
      secondaryStore: bestPair.secondary,
      groceryTotal: bestPair.groceryTotal,
      grossGrocerySavingsVsWinner: Math.max(0, grossSavings),
      extraRoundTripPetrolCost: Math.max(0, bestPair.extraPetrol),
      netSavingsVsSingleWinner: bestPair.netSavingsVsWinner,
      worthSplitting,
      allocations: bestPair.allocations,
    },
    verdictTitle,
    verdictDetail,
    source: 'offline-math',
  };
}

export function auditReceiptShrinkflation(
  items: ScannedReceiptItem[],
  priceHistory: PriceHistoryEntry[],
  baselineStaples: StapleItem[]
): ShrinkflationAlert[] {
  const alerts: ShrinkflationAlert[] = [];

  for (const item of items) {
    const weight = Math.max(1, item.weightOrVolumeGrams || 100);
    const currentPer100 = (item.unitPriceZar / weight) * 100;
    const normLower = item.normalizedGenericName.toLowerCase();

    // Find matching history first, else match baseline staples
    const matchingHistory = priceHistory
      .filter((h) => {
        const hLower = h.normalizedName.toLowerCase();
        return (
          hLower === normLower ||
          hLower.includes(normLower.slice(0, 10)) ||
          normLower.includes(hLower.slice(0, 10))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date))[0];

    let prevPer100: number | null = matchingHistory ? matchingHistory.pricePer100 : null;
    let prevSize: number = matchingHistory ? matchingHistory.unitWeightGrams : weight;

    if (prevPer100 === null) {
      const baselineMatch = baselineStaples.find((s) => {
        const sLower = s.name.toLowerCase();
        const words = normLower.split(/\s+/).filter((w) => w.length > 3);
        return words.some((w) => sLower.includes(w));
      });
      if (baselineMatch) {
        const avgPrice =
          (baselineMatch.prices.checkers.shelfPrice +
            baselineMatch.prices.pnp.shelfPrice +
            baselineMatch.prices.shoprite.shelfPrice) /
          3;
        prevPer100 = (avgPrice / baselineMatch.unitWeightGrams) * 100;
        prevSize = baselineMatch.unitWeightGrams;
      }
    }

    if (prevPer100 && prevPer100 > 0) {
      const deltaPct = Math.round(((currentPer100 - prevPer100) / prevPer100) * 100);
      if (weight < prevSize * 0.96 && deltaPct >= 4) {
        alerts.push({
          itemName: item.itemName,
          type: 'shrinkflation',
          deltaPct,
          previousUnitPricePer100: Math.round(prevPer100 * 100) / 100,
          currentUnitPricePer100: Math.round(currentPer100 * 100) / 100,
          previousPackSize: prevSize,
          currentPackSize: weight,
          message: `Pack shrunk from ${prevSize}g/ml to ${weight}g/ml — unit cost jumped +${deltaPct}%.`,
        });
      } else if (deltaPct >= 8) {
        alerts.push({
          itemName: item.itemName,
          type: 'price_creep',
          deltaPct,
          previousUnitPricePer100: Math.round(prevPer100 * 100) / 100,
          currentUnitPricePer100: Math.round(currentPer100 * 100) / 100,
          previousPackSize: prevSize,
          currentPackSize: weight,
          message: `Price creep: +${deltaPct}% above previous unit price (${formatZar(
            prevPer100
          )}/100g vs ${formatZar(currentPer100)}/100g).`,
        });
      } else if (deltaPct <= -8) {
        alerts.push({
          itemName: item.itemName,
          type: 'good_deal',
          deltaPct,
          previousUnitPricePer100: Math.round(prevPer100 * 100) / 100,
          currentUnitPricePer100: Math.round(currentPer100 * 100) / 100,
          previousPackSize: prevSize,
          currentPackSize: weight,
          message: `Strong buy: ${Math.abs(deltaPct)}% cheaper per 100g/ml than your tracked average.`,
        });
      }
    }
  }

  return alerts;
}

export function getActiveMunicipalityTariff(settings: UserSettings): MunicipalityTariff {
  if (settings.municipalityId === 'custom') {
    return {
      id: 'custom',
      name: 'Custom Municipal Blocks',
      region: 'User-defined IBT schedule',
      vatRate: 0.15,
      notes: 'Custom inclining blocks configured in your meter settings.',
      blocks: settings.customTariffBlocks,
    };
  }
  return SA_MUNICIPAL_TARIFFS[settings.municipalityId];
}

export function getCurrentMonthKwhPurchased(logs: ElectricityPurchaseLog[]): number {
  const now = new Date();
  const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return (
    Math.round(
      logs
        .filter((log) => log.date.startsWith(currentYm))
        .reduce((sum, log) => sum + log.kwhReceived, 0) * 10
    ) / 10
  );
}

export function simulateElectricityPurchase(
  tariff: MunicipalityTariff,
  kwhAlreadyUsedThisMonth: number,
  purchaseAmountZar: number,
  dayOfMonth = new Date().getDate()
): ElectricitySimulationResult {
  const sortedBlocks = [...tariff.blocks].sort((a, b) => a.minKwh - b.minKwh);
  const startKwh = Math.max(0, kwhAlreadyUsedThisMonth);
  let remainingRand = Math.max(0, purchaseAmountZar);
  let currentCursorKwh = startKwh;
  let totalKwhGained = 0;

  const blockBreakdown: ElectricitySimulationResult['blockBreakdown'] = [];

  const findBlockForUsage = (kwh: number): TariffBlock => {
    return (
      sortedBlocks.find(
        (b) => kwh >= b.minKwh && (b.maxKwh === null || kwh < b.maxKwh)
      ) ?? sortedBlocks[sortedBlocks.length - 1]
    );
  };

  const startingBlock = findBlockForUsage(startKwh);

  while (remainingRand > 0.001) {
    const block = findBlockForUsage(currentCursorKwh);
    const rate = Math.max(0.1, block.rateInclVat);
    const kwhCapacityInBlock =
      block.maxKwh === null ? Infinity : Math.max(0, block.maxKwh - currentCursorKwh);

    const kwhAffordable = remainingRand / rate;
    const kwhBoughtInBlock = Math.min(kwhCapacityInBlock, kwhAffordable);
    const costInBlock = kwhBoughtInBlock * rate;

    if (kwhBoughtInBlock > 0) {
      blockBreakdown.push({
        blockLabel: block.label,
        kwh: Math.round(kwhBoughtInBlock * 10) / 10,
        rateInclVat: rate,
        costZar: Math.round(costInBlock * 100) / 100,
      });
    }

    totalKwhGained += kwhBoughtInBlock;
    currentCursorKwh += kwhBoughtInBlock;
    remainingRand -= costInBlock;

    if (block.maxKwh === null || kwhBoughtInBlock === kwhAffordable) {
      break;
    }
  }

  const endingBlock = findBlockForUsage(Math.max(0, currentCursorKwh - 0.01));
  const kwhRemainingInStartingBlock =
    startingBlock.maxKwh === null
      ? null
      : Math.max(0, Math.round((startingBlock.maxKwh - startKwh) * 10) / 10);

  const maxOptimalSpendBeforeNextCliff =
    kwhRemainingInStartingBlock === null
      ? null
      : Math.round(kwhRemainingInStartingBlock * startingBlock.rateInclVat * 100) / 100;

  const crossesTariffCliff = endingBlock.blockNumber > startingBlock.blockNumber;

  // Compute how much kWh you'd get if you waited until the 1st of next month (0 kWh baseline)
  let nextMonthCursor = 0;
  let nextMonthRemainingRand = Math.max(0, purchaseAmountZar);
  let nextMonthKwh = 0;
  while (nextMonthRemainingRand > 0.001) {
    const b = findBlockForUsage(nextMonthCursor);
    const rate = Math.max(0.1, b.rateInclVat);
    const cap = b.maxKwh === null ? Infinity : Math.max(0, b.maxKwh - nextMonthCursor);
    const affordable = nextMonthRemainingRand / rate;
    const kwh = Math.min(cap, affordable);
    nextMonthKwh += kwh;
    nextMonthCursor += kwh;
    nextMonthRemainingRand -= kwh * rate;
    if (b.maxKwh === null || kwh === affordable) break;
  }

  const waitUntilFirstSavingsKwh = Math.max(
    0,
    Math.round((nextMonthKwh - totalKwhGained) * 10) / 10
  );

  const effectiveRateInclVat =
    totalKwhGained > 0
      ? Math.round((purchaseAmountZar / totalKwhGained) * 100) / 100
      : startingBlock.rateInclVat;

  const daysInMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth() + 1,
    0
  ).getDate();
  const daysLeft = Math.max(0, daysInMonth - dayOfMonth);

  let advisorHeadline = `Stay inside ${startingBlock.label}`;
  let advisorDetail = `Your ${formatZar(purchaseAmountZar)} purchase yields ${totalKwhGained.toFixed(
    1
  )} kWh at ${formatZar(effectiveRateInclVat)}/kWh incl. VAT.`;

  if (crossesTariffCliff && maxOptimalSpendBeforeNextCliff !== null) {
    advisorHeadline = `Tariff Cliff Alert: ${startingBlock.blockNumber} -> Block ${endingBlock.blockNumber}`;
    if (daysLeft <= 6 && waitUntilFirstSavingsKwh >= 5) {
      advisorDetail = `Only ${daysLeft} days until month-end reset. Buy ${formatZar(
        maxOptimalSpendBeforeNextCliff
      )} today to max out ${startingBlock.label}, and wait until the 1st for the rest to gain +${waitUntilFirstSavingsKwh.toFixed(
        1
      )} free kWh.`;
    } else {
      advisorDetail = `Buying ${formatZar(
        purchaseAmountZar
      )} pushes you into ${endingBlock.label} (${formatZar(
        endingBlock.rateInclVat
      )}/kWh). Capping today's token at ${formatZar(
        maxOptimalSpendBeforeNextCliff
      )} avoids the steeper bracket.`;
    }
  } else if (startingBlock.blockNumber >= 3 && daysLeft <= 5 && waitUntilFirstSavingsKwh >= 8) {
    advisorHeadline = `Wait ${daysLeft} days for 1st-of-Month Reset`;
    advisorDetail = `You are currently paying ${formatZar(
      startingBlock.rateInclVat
    )}/kWh. Waiting until the 1st yields +${waitUntilFirstSavingsKwh.toFixed(
      1
    )} extra kWh on ${formatZar(purchaseAmountZar)}.`;
  }

  return {
    amountZar: purchaseAmountZar,
    kwhReceived: Math.round(totalKwhGained * 10) / 10,
    effectiveRateInclVat,
    startingBlock,
    endingBlock,
    kwhRemainingInStartingBlock,
    maxOptimalSpendBeforeNextCliff,
    crossesTariffCliff,
    blockBreakdown,
    waitUntilFirstSavingsKwh,
    advisorHeadline,
    advisorDetail,
  };
}

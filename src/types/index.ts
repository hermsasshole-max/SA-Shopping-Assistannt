export type GroceryRetailerId =
  | 'checkers'
  | 'shoprite'
  | 'pnp'
  | 'woolworths'
  | 'spar'
  | 'makro';

export type RetailerId = GroceryRetailerId | 'clicks' | 'dischem';

export interface RetailerInfo {
  id: RetailerId;
  name: string;
  shortName: string;
  loyaltyProgramName: string;
  brandColor: string;
  defaultDistanceKm: number;
  isGrocery: boolean;
}

export type StapleCategory =
  | 'Pantry'
  | 'Dairy & Eggs'
  | 'Bakery & Meat'
  | 'Beverages'
  | 'Cleaning & Care';

export interface StorePricePoint {
  shelfPrice: number;
  loyaltyPrice?: number;
}

export interface StapleItem {
  id: string;
  name: string;
  brand: string;
  category: StapleCategory;
  unitLabel: string;
  unitWeightGrams: number;
  prices: Record<GroceryRetailerId, StorePricePoint>;
  isCustom?: boolean;
}

export interface BasketItem {
  id: string;
  stapleId: string;
  name: string;
  unitLabel: string;
  unitWeightGrams: number;
  quantity: number;
  checked: boolean;
}

export interface StoreBasketBreakdown {
  retailerId: GroceryRetailerId;
  retailerName: string;
  loyaltyProgramName: string;
  hasLoyaltyCard: boolean;
  shelfTotal: number;
  loyaltySavings: number;
  effectiveGroceryTotal: number;
  distanceKm: number;
  roundTripPetrolCost: number;
  netTotalWithPetrol: number;
}

export interface SplitBasketItemAllocation {
  itemName: string;
  quantity: number;
  retailerId: GroceryRetailerId;
  unitPrice: number;
  lineTotal: number;
}

export interface BasketOptimizationResult {
  storeBreakdowns: StoreBasketBreakdown[];
  singleStoreWinner: StoreBasketBreakdown;
  singleStoreRunnerUp: StoreBasketBreakdown;
  splitStrategy: {
    primaryStore: GroceryRetailerId;
    secondaryStore: GroceryRetailerId;
    groceryTotal: number;
    grossGrocerySavingsVsWinner: number;
    extraRoundTripPetrolCost: number;
    netSavingsVsSingleWinner: number;
    worthSplitting: boolean;
    allocations: SplitBasketItemAllocation[];
  };
  verdictTitle: string;
  verdictDetail: string;
  source: 'offline-math' | 'gemini-agent';
}

export interface ScannedReceiptItem {
  itemName: string;
  normalizedGenericName: string;
  brand: string;
  weightOrVolumeGrams: number;
  quantity: number;
  unitPriceZar: number;
  promoDiscountZar: number;
}

export interface ShrinkflationAlert {
  itemName: string;
  type: 'price_creep' | 'shrinkflation' | 'good_deal';
  deltaPct: number;
  previousUnitPricePer100: number;
  currentUnitPricePer100: number;
  previousPackSize: number;
  currentPackSize: number;
  message: string;
}

export interface ScannedReceipt {
  id: string;
  storeName: string;
  branchSuburb: string;
  date: string;
  totalPaid: number;
  loyaltySavingsTotal: number;
  items: ScannedReceiptItem[];
  shrinkflationAlerts: ShrinkflationAlert[];
  analysisMode: 'gemini-vision' | 'offline-parser';
  createdAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  normalizedName: string;
  brand: string;
  storeName: string;
  branchSuburb: string;
  date: string;
  unitWeightGrams: number;
  unitPriceZar: number;
  pricePer100: number;
  promoDiscountZar: number;
  source: 'receipt' | 'manual';
}

export type MunicipalityId =
  | 'tshwane'
  | 'joburg'
  | 'capetown'
  | 'ethekwini'
  | 'ekurhuleni'
  | 'custom';

export interface TariffBlock {
  blockNumber: number;
  label: string;
  minKwh: number;
  maxKwh: number | null;
  rateExclVat: number;
  rateInclVat: number;
}

export interface MunicipalityTariff {
  id: MunicipalityId;
  name: string;
  region: string;
  vatRate: number;
  blocks: TariffBlock[];
  notes: string;
}

export interface ElectricitySimulationResult {
  amountZar: number;
  kwhReceived: number;
  effectiveRateInclVat: number;
  startingBlock: TariffBlock;
  endingBlock: TariffBlock;
  kwhRemainingInStartingBlock: number | null;
  maxOptimalSpendBeforeNextCliff: number | null;
  crossesTariffCliff: boolean;
  blockBreakdown: {
    blockLabel: string;
    kwh: number;
    rateInclVat: number;
    costZar: number;
  }[];
  waitUntilFirstSavingsKwh: number;
  advisorHeadline: string;
  advisorDetail: string;
}

export interface ElectricityPurchaseLog {
  id: string;
  date: string;
  municipalityId: MunicipalityId;
  amountZar: number;
  kwhReceived: number;
  effectiveRatePerKwh: number;
  tokenLast4?: string;
}

export type BarcodeFormat = 'EAN13' | 'CODE128';

export interface LoyaltyCard {
  id: string;
  retailerId: RetailerId;
  programName: string;
  cardNumber: string;
  barcodeFormat: BarcodeFormat;
  holderName: string;
  pointsBalance?: number;
  pointsExpiryDate?: string;
  notes?: string;
  updatedAt: string;
}

export interface UserSettings {
  fuelConsumptionLPer100Km: number;
  petrolPriceZarPerL: number;
  storeDistancesKm: Record<GroceryRetailerId, number>;
  activeLoyaltyPrograms: RetailerId[];
  municipalityId: MunicipalityId;
  customTariffBlocks: TariffBlock[];
  geminiApiKey: string;
  offlineOnlyMode: boolean;
}

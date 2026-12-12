import { useEffect, useMemo, useState } from 'react';
import {
  Bolt,
  CreditCard,
  ScanLine,
  Settings,
  ShoppingBasket,
} from 'lucide-react';
import { LoyaltyWalletView } from './components/LoyaltyWalletView';
import { PrepaidPowerView } from './components/PrepaidPowerView';
import { ReceiptScannerView } from './components/ReceiptScannerView';
import { SettingsDrawer } from './components/SettingsDrawer';
import { SmartBasketView } from './components/SmartBasketView';
import {
  DEFAULT_USER_SETTINGS,
  INITIAL_STARTER_BASKET,
  SA_BASELINE_STAPLES,
} from './data/saStaples';
import { loadPersistedState, storageRepo } from './services/storage';
import type {
  BasketItem,
  ElectricityPurchaseLog,
  LoyaltyCard,
  PriceHistoryEntry,
  ScannedReceipt,
  StapleItem,
  UserSettings,
} from './types';

type ActiveTab = 'basket' | 'scanner' | 'power' | 'wallet';

const NAV_TABS: Array<{
  id: ActiveTab;
  desktopLabel: string;
  mobileLabel: string;
  icon: typeof ShoppingBasket;
}> = [
  {
    id: 'basket',
    desktopLabel: 'Smart Basket',
    mobileLabel: 'Basket',
    icon: ShoppingBasket,
  },
  {
    id: 'scanner',
    desktopLabel: 'Till-Slip Audit',
    mobileLabel: 'Scanner',
    icon: ScanLine,
  },
  {
    id: 'power',
    desktopLabel: 'Prepaid Power',
    mobileLabel: 'Power',
    icon: Bolt,
  },
  {
    id: 'wallet',
    desktopLabel: 'Loyalty Wallet',
    mobileLabel: 'Wallet',
    icon: CreditCard,
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('basket');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [basket, setBasket] = useState<BasketItem[]>(INITIAL_STARTER_BASKET);
  const [customStaples, setCustomStaples] = useState<StapleItem[]>([]);
  const [priceHistory, setPriceHistory] = useState<PriceHistoryEntry[]>([]);
  const [receipts, setReceipts] = useState<ScannedReceipt[]>([]);
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCard[]>([]);
  const [electricityLogs, setElectricityLogs] = useState<ElectricityPurchaseLog[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_USER_SETTINGS);

  useEffect(() => {
    let active = true;
    loadPersistedState().then((state) => {
      if (!active) return;
      setBasket(state.basket);
      setCustomStaples(state.customStaples);
      setPriceHistory(state.priceHistory);
      setReceipts(state.receipts);
      setLoyaltyCards(state.loyaltyCards);
      setElectricityLogs(state.electricityLogs);
      setSettings(state.settings);
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const allStaples = useMemo(
    () => [...customStaples, ...SA_BASELINE_STAPLES],
    [customStaples]
  );

  const handleUpdateBasket = (next: BasketItem[]) => {
    setBasket(next);
    void storageRepo.saveBasket(next);
  };

  const handleAddCustomStaple = (item: StapleItem) => {
    const next = [item, ...customStaples];
    setCustomStaples(next);
    void storageRepo.saveCustomStaples(next);
  };

  const handleSaveReceipt = (
    receipt: ScannedReceipt,
    newEntries: PriceHistoryEntry[]
  ) => {
    const nextReceipts = [receipt, ...receipts];
    const nextHistory = [...newEntries, ...priceHistory];
    setReceipts(nextReceipts);
    setPriceHistory(nextHistory);
    void storageRepo.saveReceipts(nextReceipts);
    void storageRepo.savePriceHistory(nextHistory);
  };

  const handleAddPowerLog = (log: ElectricityPurchaseLog) => {
    const next = [log, ...electricityLogs];
    setElectricityLogs(next);
    void storageRepo.saveElectricityLogs(next);
  };

  const handleDeletePowerLog = (id: string) => {
    const next = electricityLogs.filter((l) => l.id !== id);
    setElectricityLogs(next);
    void storageRepo.saveElectricityLogs(next);
  };

  const handleSaveLoyaltyCard = (card: LoyaltyCard) => {
    const next = [card, ...loyaltyCards];
    setLoyaltyCards(next);
    void storageRepo.saveLoyaltyCards(next);
  };

  const handleDeleteLoyaltyCard = (id: string) => {
    const next = loyaltyCards.filter((c) => c.id !== id);
    setLoyaltyCards(next);
    void storageRepo.saveLoyaltyCards(next);
  };

  const handleUpdateSettings = (next: UserSettings) => {
    setSettings(next);
    void storageRepo.saveSettings(next);
  };

  const handleClearUserData = async () => {
    const empty = await storageRepo.clearAllUserData();
    setBasket(empty.basket);
    setCustomStaples(empty.customStaples);
    setPriceHistory(empty.priceHistory);
    setReceipts(empty.receipts);
    setLoyaltyCards(empty.loyaltyCards);
    setElectricityLogs(empty.electricityLogs);
    setSettings(empty.settings);
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Compact Sticky Top App Bar (3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 pt-safe bg-[#0B0F17]/90 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('basket')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-lg"
          >
            <img
              src="./app-icon.svg"
              alt="RandSense SA icon"
              className="w-8 h-8 rounded-lg shrink-0"
            />
            <span className="text-base sm:text-lg font-bold tracking-tight text-white">
              RandSense SA
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Primary sections"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-500 text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.desktopLabel}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#131B2E] hover:bg-slate-800 border border-slate-700/80 text-sm font-medium text-slate-100 flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              aria-label="Open app and fuel settings"
            >
              <Settings className="w-4 h-4 text-blue-400" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10">
        {!hydrated ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Loading offline store database...
          </div>
        ) : (
          <>
            {activeTab === 'basket' && (
              <SmartBasketView
                basket={basket}
                allStaples={allStaples}
                settings={settings}
                onUpdateBasket={handleUpdateBasket}
                onAddCustomStaple={handleAddCustomStaple}
              />
            )}

            {activeTab === 'scanner' && (
              <ReceiptScannerView
                receipts={receipts}
                priceHistory={priceHistory}
                allStaples={allStaples}
                settings={settings}
                onSaveReceipt={handleSaveReceipt}
              />
            )}

            {activeTab === 'power' && (
              <PrepaidPowerView
                settings={settings}
                logs={electricityLogs}
                onUpdateSettings={handleUpdateSettings}
                onAddLog={handleAddPowerLog}
                onDeleteLog={handleDeletePowerLog}
              />
            )}

            {activeTab === 'wallet' && (
              <LoyaltyWalletView
                cards={loyaltyCards}
                onSaveCard={handleSaveLoyaltyCard}
                onDeleteCard={handleDeleteLoyaltyCard}
              />
            )}
          </>
        )}
      </main>

      {/* Quick-Scan FAB (Visible when not on Scanner tab) */}
      {activeTab !== 'scanner' && (
        <button
          type="button"
          onClick={() => setActiveTab('scanner')}
          className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-30 min-h-[48px] px-4 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-semibold text-sm shadow-xl shadow-blue-950/50 flex items-center gap-2 transition-transform"
          aria-label="Quick scan till slip"
        >
          <ScanLine className="w-5 h-5" />
          <span>Scan Slip</span>
        </button>
      )}

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#0B0F17]/95 backdrop-blur-md border-t border-slate-800/90 grid grid-cols-4 items-center"
        aria-label="Mobile navigation"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[48px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-blue-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {tab.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Settings & Offline/BYOK Drawer */}
      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onClearUserData={handleClearUserData}
        counts={{
          basket: basket.length,
          receipts: receipts.length,
          priceHistory: priceHistory.length,
          loyaltyCards: loyaltyCards.length,
          electricityLogs: electricityLogs.length,
        }}
      />
    </div>
  );
}

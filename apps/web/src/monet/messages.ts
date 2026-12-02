export const monetMessages = {
  en: {
    open: 'Open MONET connection', close: 'Close MONET connection', title: 'MONET connection',
    disconnected: 'Disconnected', connected: 'Connected', unavailable: 'Unavailable',
    loading: 'Checking connection…', error: 'Could not load connection status.', retry: 'Try again',
    catalogue: 'Catalogue import', purchases: 'Purchase import', prices: 'Price history', offers: 'Current offers',
    disabled: 'This capability is unavailable until MONET provides a verified read-only service contract.',
    localData: 'Your DALI catalogue, inventory, and recipes remain available without MONET.',
  },
  sk: {
    open: 'Otvoriť pripojenie MONET', close: 'Zatvoriť pripojenie MONET', title: 'Pripojenie MONET',
    disconnected: 'Odpojené', connected: 'Pripojené', unavailable: 'Nedostupné',
    loading: 'Kontroluje sa pripojenie…', error: 'Stav pripojenia sa nepodarilo načítať.', retry: 'Skúsiť znova',
    catalogue: 'Import katalógu', purchases: 'Import nákupov', prices: 'História cien', offers: 'Aktuálne ponuky',
    disabled: 'Táto funkcia nie je dostupná, kým MONET neposkytne overené servisné oprávnenie iba na čítanie.',
    localData: 'Katalóg, zásoby a recepty v DALI zostávajú dostupné aj bez MONET.',
  },
} as const;

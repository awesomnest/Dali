export const monetMessages = {
  en: {
    open: 'Open MONET connection', close: 'Close MONET connection', title: 'MONET connection',
    disconnected: 'Disconnected', connected: 'Connected', configured: 'Configured; connection not yet verified', unavailable: 'Unavailable',
    loading: 'Checking connection…', error: 'Could not load connection status.', retry: 'Try again',
    catalogue: 'Catalogue import', purchases: 'Purchase import', prices: 'Price history', offers: 'Current offers',
    disabled: 'Some capabilities are unavailable on this MONET connection.',
    consent: 'Allow MONET connection and food data access', saveConsent: 'Save permission', consentSaved: 'Permission saved.',
    syncCatalogue: 'Sync catalogue', reviewCatalogue: 'Review catalogue mappings', confirmCatalogue: 'Confirm mapping', catalogueConfirmed: 'Mapping confirmed.', syncIncomplete: 'More pages remain. Run sync again.',
    origin: 'MONET server URL', secret: 'Read-only service token', approveLocal: 'Allow this local HTTP server', save: 'Save connection', test: 'Test connection', disconnect: 'Disconnect', sync: 'Sync purchases', review: 'Review purchases', ingredient: 'Ingredient', location: 'Storage location', choose: 'Choose', confirm: 'Confirm purchase', saved: 'Connection saved.', tested: 'Connection test passed.', testFailed: 'Connection test failed or the service is unsupported.', disconnectedNotice: 'Connection removed.', synced: 'Purchase page processed.', syncMore: 'Purchase page processed. Sync again to load more.', confirmed: 'Purchase confirmed.', revoked: 'Access revoked', actionError: 'The action could not be completed. Check the connection and try again.', reviewError: 'Purchase review could not be loaded.',
    localData: 'Your DALI catalogue, inventory, and recipes remain available without MONET.',
  },
  sk: {
    open: 'Otvoriť pripojenie MONET', close: 'Zatvoriť pripojenie MONET', title: 'Pripojenie MONET',
    disconnected: 'Odpojené', connected: 'Pripojené', configured: 'Nastavené; pripojenie zatiaľ neoverené', unavailable: 'Nedostupné',
    loading: 'Kontroluje sa pripojenie…', error: 'Stav pripojenia sa nepodarilo načítať.', retry: 'Skúsiť znova',
    catalogue: 'Import katalógu', purchases: 'Import nákupov', prices: 'História cien', offers: 'Aktuálne ponuky',
    disabled: 'Niektoré funkcie tohto pripojenia MONET nie sú dostupné.',
    consent: 'Povoliť pripojenie MONET a prístup k údajom o potravinách', saveConsent: 'Uložiť súhlas', consentSaved: 'Súhlas uložený.',
    syncCatalogue: 'Synchronizovať katalóg', reviewCatalogue: 'Skontrolovať priradenia katalógu', confirmCatalogue: 'Potvrdiť priradenie', catalogueConfirmed: 'Priradenie potvrdené.', syncIncomplete: 'Zostávajú ďalšie strany. Spustite synchronizáciu znova.',
    origin: 'Adresa servera MONET', secret: 'Servisný token iba na čítanie', approveLocal: 'Povoliť tento lokálny HTTP server', save: 'Uložiť pripojenie', test: 'Otestovať pripojenie', disconnect: 'Odpojiť', sync: 'Synchronizovať nákupy', review: 'Skontrolovať nákupy', ingredient: 'Surovina', location: 'Miesto uskladnenia', choose: 'Vyberte', confirm: 'Potvrdiť nákup', saved: 'Pripojenie uložené.', tested: 'Test pripojenia bol úspešný.', testFailed: 'Test pripojenia zlyhal alebo služba nie je podporovaná.', disconnectedNotice: 'Pripojenie odstránené.', synced: 'Stránka nákupov spracovaná.', syncMore: 'Stránka nákupov spracovaná. Ďalšie načítate opätovnou synchronizáciou.', confirmed: 'Nákup potvrdený.', revoked: 'Prístup bol odvolaný', actionError: 'Akciu sa nepodarilo dokončiť. Skontrolujte pripojenie a skúste znova.', reviewError: 'Kontrolu nákupov sa nepodarilo načítať.',
    localData: 'Katalóg, zásoby a recepty v DALI zostávajú dostupné aj bez MONET.',
  },
} as const;

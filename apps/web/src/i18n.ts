export type Locale = 'en' | 'sk';

export const messages = {
  en: {
    claimTitle: 'Claim this server', claimCode: 'Setup code', claimHelp: 'Use the setup code saved by your DALI installation to create the first administrator.', claimPasswordHelp: 'Use at least 12 characters.', claiming: 'Claiming server…', claimError: 'Could not claim the server. Check the setup code and try again. If it has already been claimed, sign in.', claimUnconfigured: 'Ask the server operator to enable browser setup or create the first administrator on the host.', retry: 'Check again',
    title: 'Welcome to DALI', subtitle: 'Sign in to your household.', email: 'Email', password: 'Password', signIn: 'Sign in', signingIn: 'Signing in…', signOut: 'Sign out', language: 'Language', theme: 'Theme', system: 'System', light: 'Light', dark: 'Dark', welcome: 'Your household', signedIn: 'Signed in as', today: 'Today', foundation: 'Your household workspace is ready. Food management and planning will arrive in later milestones.', loginError: 'Sign in failed. Check your credentials and try again.', requestError: 'The request could not be completed. Please try again.', loading: 'Loading…', home: 'DALI home', sessionExpired: 'Your session has ended. Sign in again.',
  },
  sk: {
    claimTitle: 'Prevziať správu servera', claimCode: 'Kód nastavenia', claimHelp: 'Pomocou kódu uloženého pri inštalácii DALI vytvorte prvého správcu.', claimPasswordHelp: 'Použite aspoň 12 znakov.', claiming: 'Nastavuje sa správca…', claimError: 'Server sa nepodarilo nastaviť. Skontrolujte kód a skúste to znova. Ak je server už nastavený, prihláste sa.', claimUnconfigured: 'Požiadajte prevádzkovateľa, aby povolil nastavenie v prehliadači alebo vytvoril správcu priamo na serveri.', retry: 'Skontrolovať znova',
    title: 'Vitajte v DALI', subtitle: 'Prihláste sa do svojej domácnosti.', email: 'E-mail', password: 'Heslo', signIn: 'Prihlásiť sa', signingIn: 'Prihlasovanie…', signOut: 'Odhlásiť sa', language: 'Jazyk', theme: 'Vzhľad', system: 'Podľa systému', light: 'Svetlý', dark: 'Tmavý', welcome: 'Vaša domácnosť', signedIn: 'Prihlásený účet', today: 'Dnes', foundation: 'Priestor vašej domácnosti je pripravený. Správa potravín a plánovanie pribudnú v ďalších etapách.', loginError: 'Prihlásenie zlyhalo. Skontrolujte údaje a skúste to znova.', requestError: 'Požiadavku sa nepodarilo dokončiť. Skúste to znova.', loading: 'Načítava sa…', home: 'Úvodná stránka DALI', sessionExpired: 'Platnosť prihlásenia vypršala. Prihláste sa znova.',
  },
} as const;

export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'sk' ? 'sk-SK' : 'en-GB', { dateStyle: 'long' }).format(date);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'sk' ? 'sk-SK' : 'en-GB').format(value);
}

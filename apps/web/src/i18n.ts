export type Locale = 'en' | 'sk';

export const messages = {
  en: {
    title: 'Welcome to DALI', subtitle: 'Sign in to your household.', email: 'Email', password: 'Password', signIn: 'Sign in', signingIn: 'Signing in…', signOut: 'Sign out', language: 'Language', theme: 'Theme', system: 'System', light: 'Light', dark: 'Dark', welcome: 'Your household', signedIn: 'Signed in as', today: 'Today', foundation: 'Your household workspace is ready. Food management and planning will arrive in later milestones.', loginError: 'Sign in failed. Check your credentials and try again.', requestError: 'The request could not be completed. Please try again.', loading: 'Loading…', home: 'DALI home',
  },
  sk: {
    title: 'Vitajte v DALI', subtitle: 'Prihláste sa do svojej domácnosti.', email: 'E-mail', password: 'Heslo', signIn: 'Prihlásiť sa', signingIn: 'Prihlasovanie…', signOut: 'Odhlásiť sa', language: 'Jazyk', theme: 'Vzhľad', system: 'Podľa systému', light: 'Svetlý', dark: 'Tmavý', welcome: 'Vaša domácnosť', signedIn: 'Prihlásený účet', today: 'Dnes', foundation: 'Priestor vašej domácnosti je pripravený. Správa potravín a plánovanie pribudnú v ďalších etapách.', loginError: 'Prihlásenie zlyhalo. Skontrolujte údaje a skúste to znova.', requestError: 'Požiadavku sa nepodarilo dokončiť. Skúste to znova.', loading: 'Načítava sa…', home: 'Úvodná stránka DALI',
  },
} as const;

export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'sk' ? 'sk-SK' : 'en-GB', { dateStyle: 'long' }).format(date);
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale === 'sk' ? 'sk-SK' : 'en-GB').format(value);
}

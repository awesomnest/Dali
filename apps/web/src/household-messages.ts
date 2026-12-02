import { RequestError } from './auth';

export const householdMessages = {
  en: {
    navigation: 'Household sections', settings: 'Household settings', householdName: 'Household name',
    members: 'Members', accounts: 'Accounts', attendance: 'Meal attendance',
    noMembers: 'There are no member profiles yet.', noAccounts: 'There are no accounts yet.',
    addMember: 'Add member', editMember: 'Edit member', addAccount: 'Add account', editAccount: 'Edit account',
    edit: 'Edit', cancel: 'Cancel', save: 'Save', saving: 'Saving…', saved: 'Saved.',
    memberName: 'Member name', ageGroup: 'Age group', portion: 'Default recipe portions',
    mealParticipation: 'Usual meals', dietaryConstraints: 'Dietary constraints',
    dietaryPreferences: 'Dietary preferences', onePerLine: 'Enter one item per line.',
    linkedAccount: 'Linked account', noLink: 'No linked account', role: 'Role',
    ADMIN: 'Administrator', ADULT: 'Adult', CHILD: 'Child', newPassword: 'New password',
    keepPassword: 'Leave blank to keep the current password.',
    date: 'Date', meal: 'Meal', chooseAttendance: 'Load attendance',
    breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack',
    guests: 'Guests', addGuest: 'Add guest', removeGuest: 'Remove guest', guestName: 'Guest name',
    peopleServed: 'People served', recipePortions: 'Recipe portions',
    retry: 'Try again', invalid: 'Check the values you entered and try again.',
    forbidden: 'Your account does not have permission for this action.',
    conflict: 'These changes conflict with existing settings. Check for duplicate accounts or links, or whether the last administrator would lose access.',
    sessionExpired: 'Your session has ended. Sign in again.',
  },
  sk: {
    navigation: 'Sekcie domácnosti', settings: 'Nastavenia domácnosti', householdName: 'Názov domácnosti',
    members: 'Členovia', accounts: 'Účty', attendance: 'Účasť pri jedle',
    noMembers: 'Zatiaľ tu nie sú žiadne profily členov.', noAccounts: 'Zatiaľ tu nie sú žiadne účty.',
    addMember: 'Pridať člena', editMember: 'Upraviť člena', addAccount: 'Pridať účet', editAccount: 'Upraviť účet',
    edit: 'Upraviť', cancel: 'Zrušiť', save: 'Uložiť', saving: 'Ukladá sa…', saved: 'Uložené.',
    memberName: 'Meno člena', ageGroup: 'Veková skupina', portion: 'Predvolený počet porcií receptu',
    mealParticipation: 'Obvyklé jedlá', dietaryConstraints: 'Stravovacie obmedzenia',
    dietaryPreferences: 'Stravovacie preferencie', onePerLine: 'Zadajte jednu položku na riadok.',
    linkedAccount: 'Prepojený účet', noLink: 'Bez prepojeného účtu', role: 'Rola',
    ADMIN: 'Správca', ADULT: 'Dospelý', CHILD: 'Dieťa', newPassword: 'Nové heslo',
    keepPassword: 'Ak heslo nechcete zmeniť, pole nechajte prázdne.',
    date: 'Dátum', meal: 'Jedlo', chooseAttendance: 'Načítať účasť',
    breakfast: 'Raňajky', lunch: 'Obed', dinner: 'Večera', snack: 'Desiata alebo olovrant',
    guests: 'Hostia', addGuest: 'Pridať hosťa', removeGuest: 'Odstrániť hosťa', guestName: 'Meno hosťa',
    peopleServed: 'Počet stravníkov', recipePortions: 'Porcie receptu',
    retry: 'Skúsiť znova', invalid: 'Skontrolujte zadané hodnoty a skúste to znova.',
    forbidden: 'Váš účet nemá oprávnenie na túto akciu.',
    conflict: 'Zmeny sú v konflikte s nastaveniami. Skontrolujte duplicitné účty alebo prepojenia a overte, či posledný správca nestratí prístup.',
    sessionExpired: 'Platnosť prihlásenia vypršala. Prihláste sa znova.',
  },
} as const;

export function requestMessage(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 400) return 'invalid';
    if (error.status === 401) return 'sessionExpired';
    if (error.status === 403) return 'forbidden';
    if (error.status === 409) return 'conflict';
  }
  return 'requestError';
}

export type RequestMessage = ReturnType<typeof requestMessage>;

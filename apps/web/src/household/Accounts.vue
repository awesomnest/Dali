<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import { household, roles, type Account, type AccountInput, type Role } from '../household';
import { householdMessages, requestMessage, type RequestMessage } from '../household-messages';
import { messages, type Locale } from '../i18n';

const props = defineProps<{ locale: Locale; accounts: Account[] }>();
const emit = defineEmits<{ saved: [account: Account, passwordChanged: boolean] }>();
const t = computed(() => householdMessages[props.locale]);
const base = computed(() => messages[props.locale]);
const editing = ref(false);
const editingAccount = ref<Account>();
const email = ref('');
const password = ref('');
const role = ref<Role>('ADULT');
const accountLocale = ref<Locale>(props.locale);
const emailInput = ref<HTMLInputElement>();
const busy = ref(false);
const feedback = ref<RequestMessage | 'saved'>();
let editButton: HTMLElement | null = null;

async function edit(event: Event, account?: Account) {
  editButton = event.currentTarget as HTMLElement;
  editingAccount.value = account ? { ...account } : undefined;
  email.value = account?.email ?? '';
  role.value = account?.role ?? 'ADULT';
  accountLocale.value = account?.locale ?? props.locale;
  password.value = '';
  editing.value = true;
  feedback.value = undefined;
  await nextTick();
  emailInput.value?.focus();
}

async function close() {
  password.value = '';
  editing.value = false;
  await nextTick();
  editButton?.focus();
}

async function save() {
  const previous = editingAccount.value;
  const newPassword = password.value;
  const input: Partial<AccountInput> = {
    ...(email.value !== previous?.email ? { email: email.value } : {}),
    ...(role.value !== previous?.role ? { role: role.value } : {}),
    ...(accountLocale.value !== previous?.locale ? { locale: accountLocale.value } : {}),
    ...(newPassword ? { password: newPassword } : {}),
  };
  if (previous && !Object.keys(input).length) {
    await close();
    return;
  }
  password.value = '';
  busy.value = true;
  feedback.value = undefined;
  try {
    const account = previous
      ? await household.updateAccount(previous.id, input)
      : await household.createAccount({ email: email.value, role: role.value, locale: accountLocale.value, password: newPassword });
    emit('saved', account, Boolean(newPassword));
    feedback.value = 'saved';
    busy.value = false;
    await close();
  } catch (error) {
    feedback.value = requestMessage(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section id="household-accounts" class="household-panel" aria-labelledby="accounts-title">
    <div class="panel-heading">
      <h2 id="accounts-title" tabindex="-1">{{ t.accounts }}</h2>
      <button type="button" :disabled="busy" @click="edit($event)">{{ t.addAccount }}</button>
    </div>
    <p v-if="!accounts.length">{{ t.noAccounts }}</p>
    <ul v-else class="household-list">
      <li v-for="account in accounts" :key="account.id">
        <div>
          <strong>{{ account.email }}</strong>
          <span>{{ t[account.role] }}</span>
        </div>
        <button type="button" :aria-label="`${t.editAccount} — ${account.email}`" :disabled="busy" @click="edit($event, account)">{{ t.edit }}</button>
      </li>
    </ul>
    <form v-if="editing" class="household-form" @submit.prevent="save">
      <h3>{{ editingAccount ? t.editAccount : t.addAccount }}</h3>
      <div class="household-fields">
        <label>{{ base.email }}<input ref="emailInput" v-model.trim="email" type="email" maxlength="254" autocomplete="off" required></label>
        <label>{{ editingAccount ? t.newPassword : base.password }}
          <input v-model="password" type="password" minlength="12" maxlength="1024" autocomplete="new-password"
                 :required="!editingAccount" aria-describedby="account-password-help">
        </label>
        <label>{{ t.role }}
          <select v-model="role">
            <option v-for="option in roles" :key="option" :value="option">{{ t[option] }}</option>
          </select>
        </label>
        <label>{{ base.language }}
          <select v-model="accountLocale">
            <option value="en" lang="en">English</option>
            <option value="sk" lang="sk">Slovenčina</option>
          </select>
        </label>
      </div>
      <p id="account-password-help" class="field-help">{{ base.claimPasswordHelp }} {{ editingAccount ? t.keepPassword : '' }}</p>
      <div class="household-actions">
        <button type="submit" class="household-primary" :disabled="busy">{{ busy ? t.saving : t.save }}</button>
        <button type="button" :disabled="busy" @click="close">{{ t.cancel }}</button>
      </div>
    </form>
    <p v-if="feedback === 'saved'" role="status">{{ t.saved }}</p>
    <p v-else-if="feedback" class="error" role="alert">{{ feedback === 'requestError' ? base.requestError : t[feedback] }}</p>
  </section>
</template>

<style scoped>
.household-panel { min-width:0; }
.household-form { padding:1rem; background:var(--canvas); border:1px solid var(--divider); border-radius:.5rem; }
.household-list li { gap:1rem; }
.household-list li span { color:var(--muted); font-size:.875rem; }
.household-actions { flex-wrap:wrap; }
</style>

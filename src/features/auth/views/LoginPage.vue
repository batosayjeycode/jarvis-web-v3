<script setup lang="ts">
// Login (legacy view/login.vue layout and behaviour, spec 01 §2).
import { ref } from 'vue';
import { UiButton, UiFormField, UiInput } from '@/ui/primitives';

const props = defineProps<{ onLogin: (username: string, password: string) => Promise<boolean> }>();

const username = ref('');
const password = ref('');
const loading = ref(false);

async function submit(): Promise<void> {
  loading.value = true;
  try {
    await props.onLogin(username.value, password.value);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="jv-login">
    <div class="jv-login__art">
      <div class="jv-login__tagline">
        <p class="jv-login__headline">Beauty on Your Doorstep.</p>
        <p>All work copyright of respective owner, otherwise © 2017 - 2020 Sociolla.</p>
      </div>
    </div>
    <main class="jv-login__panel">
      <img src="/img/reporting-service.png" alt="Reporting service" class="jv-login__logo" width="150" height="80" />
      <form class="jv-login__form" @submit.prevent="submit">
        <UiFormField label="Email / Username">
          <UiInput v-model="username" name="username" autocomplete="username" required />
        </UiFormField>
        <UiFormField label="Password">
          <UiInput
            v-model="password"
            type="password"
            revealable
            name="password"
            autocomplete="current-password"
            required
          />
        </UiFormField>
        <UiButton type="submit" variant="primary" class="jv-login__submit" :loading="loading">Sign in</UiButton>
      </form>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

.jv-login {
  display: flex;
  min-height: 100vh;
  background: var(--jv-color-bg-surface);
}

.jv-login__art {
  display: flex;
  flex: 1;
  align-items: flex-end;
  background: url('/img/login-background.jpg') no-repeat top / cover;

  @include bp.down(tablet) {
    display: none;
  }
}

.jv-login__tagline {
  width: 100%;
  padding: var(--jv-space-6);
  background: color-mix(
    in srgb,
    var(--jv-color-action-primary) 46%,
    transparent
  ); // legacy: the primary purple at ~46 % opacity
  color: var(--jv-color-text-inverse);

  p {
    margin: 0;
  }
}

.jv-login__headline {
  font-size: 28px;
  font-weight: 700;
}

.jv-login__panel {
  width: 496px;
  padding: 60px 40px 40px;

  @include bp.down(tablet) {
    width: 100%;
    padding: var(--jv-space-4);
  }
}

.jv-login__logo {
  display: block;
  margin-bottom: var(--jv-space-5);
}

.jv-login__form {
  display: grid;
  gap: var(--jv-space-4);
}

.jv-login__submit {
  justify-self: start;
  min-width: 120px;
}
</style>

<script setup lang="ts">
// Login (behaviour of legacy view/login.vue, spec 01 §2: username + password, one submit, errors as toasts from
// the session service). v3 layout: brand visual on the left, the form on the right; stacked below laptop width.
import { ref } from 'vue';
import { UiButton, UiFormField, UiIcon, UiInput } from '@/ui/primitives';

const props = defineProps<{ onLogin: (username: string, password: string) => Promise<boolean> }>();

const username = ref('');
const password = ref('');
const loading = ref(false);
const photoShown = ref(false);
const photoFailed = ref(false);
const year = new Date().getFullYear();

// Same licensed photo as the Home hero ("Four small glass dropper bottles of skincare serum on a black table" by
// Ela De Pure, Unsplash License). Optional: without it the visual keeps its gradient and light.
const PHOTO = '/img/home-showcase.jpg';

const FEATURES = [
  { icon: 'search', title: 'Every report, one search away', text: 'Sales, SOCO, Sinclair, inventory and more.' },
  { icon: 'globe', title: 'All your countries', text: 'Switch markets without signing in again.' },
  { icon: 'download', title: 'Ready to share', text: 'Export any table when you need it offline.' },
] as const;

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
    <aside class="jv-login__visual" aria-label="About Jarvis">
      <div class="jv-login__backdrop" aria-hidden="true">
        <span class="jv-login__glow jv-login__glow--a" />
        <span class="jv-login__glow jv-login__glow--b" />
        <span class="jv-login__glow jv-login__glow--c" />
        <img
          v-if="!photoFailed"
          class="jv-login__photo"
          :class="{ 'is-shown': photoShown }"
          :src="PHOTO"
          alt=""
          @load="photoShown = true"
          @error="photoFailed = true"
        />
        <span class="jv-login__pattern" />
      </div>

      <div class="jv-login__brand jv-login__rise" style="--i: 0">
        <img src="/img/sociolla-logo-white.png" alt="Sociolla" height="24" />
        <span class="jv-login__chip">Jarvis</span>
      </div>

      <div class="jv-login__story">
        <p class="jv-login__eyebrow jv-login__rise" style="--i: 1">Reporting platform</p>
        <p class="jv-login__headline jv-login__rise" style="--i: 2">
          Beauty on your doorstep.<br />
          <span class="jv-login__accent">The numbers behind it.</span>
        </p>
        <ul class="jv-login__features">
          <li
            v-for="(feature, idx) in FEATURES"
            :key="feature.title"
            class="jv-login__feature jv-login__rise"
            :style="{ '--i': idx + 3 }"
          >
            <span class="jv-login__feature-icon" aria-hidden="true"><UiIcon :name="feature.icon" /></span>
            <span>
              <strong>{{ feature.title }}</strong>
              <span>{{ feature.text }}</span>
            </span>
          </li>
        </ul>
      </div>

      <p class="jv-login__copyright">All work copyright of respective owner, otherwise © 2017 – {{ year }} Sociolla.</p>
    </aside>

    <main class="jv-login__panel">
      <div class="jv-login__card">
        <h1 class="jv-login__title">Welcome back</h1>
        <p class="jv-login__lead">Sign in to continue to your reports and dashboards.</p>

        <form class="jv-login__form" @submit.prevent="submit">
          <UiFormField label="Email / Username">
            <span class="jv-login__control">
              <UiIcon name="user" class="jv-login__control-icon" />
              <UiInput
                v-model="username"
                name="username"
                autocomplete="username"
                placeholder="you@sociolla.com"
                required
              />
            </span>
          </UiFormField>
          <UiFormField label="Password">
            <span class="jv-login__control">
              <UiIcon name="lock" class="jv-login__control-icon" />
              <UiInput
                v-model="password"
                type="password"
                revealable
                name="password"
                autocomplete="current-password"
                placeholder="Your password"
                required
              />
            </span>
          </UiFormField>
          <UiButton type="submit" variant="primary" class="jv-login__submit" :loading="loading">
            <span>Sign in</span>
            <UiIcon name="arrow-right" class="jv-login__submit-arrow" />
          </UiButton>
        </form>

        <p class="jv-login__help">
          <UiIcon name="info" class="jv-login__help-icon" />
          <span>Trouble signing in? Contact your Jarvis administrator.</span>
        </p>
      </div>
    </main>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

// Brand palette (theme tokens --jv-hero-*, shared with the Home hero); translucent shades are mixed from them.
$ink: var(--jv-hero-ink);
$ink-2: var(--jv-hero-ink-2);
$brand: var(--jv-hero-brand);
$lilac: var(--jv-hero-lilac);
$pink: var(--jv-hero-pink);
$blue: var(--jv-hero-blue);
$white: var(--jv-hero-text);

@function fade($color, $amount) {
  @return color-mix(in srgb, #{$color} #{$amount}, transparent);
}

.jv-login {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(440px, 1fr);
  gap: var(--jv-space-4);
  min-height: 100vh;
  padding: var(--jv-space-4);
  background:
    radial-gradient(circle at 100% 0%, fade($lilac, 18%), transparent 40%),
    radial-gradient(circle at 70% 100%, fade($pink, 10%), transparent 45%), var(--jv-color-bg-subtle);

  // Below laptop the brand visual becomes the page background and the card floats on it.
  @include bp.down(laptop) {
    position: relative;
    grid-template-rows: auto auto;
    align-content: center;
    grid-template-columns: 1fr;
    gap: 0;
    padding: 0;
    overflow: clip; // the drifting glows reach past the edges; without this, mobile browsers widen the page
    background: linear-gradient(160deg, #{$ink} 0%, #{$ink-2} 50%, #{$brand} 140%);
    isolation: isolate;
  }
}

// ---- Visual ------------------------------------------------------------------------------------------------------

.jv-login__visual {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-5);
  justify-content: space-between;
  padding: 40px 48px 32px;
  overflow: hidden;
  border-radius: var(--jv-radius-xl);
  background: linear-gradient(150deg, #{$ink} 0%, #{$ink-2} 55%, #{$brand} 130%);
  box-shadow: 0 24px 60px -24px fade($ink-2, 70%);
  color: $white;
  isolation: isolate;

  @include bp.down(laptop) {
    position: static; // the backdrop then spans the whole page
    gap: var(--jv-space-6);
    align-items: center;
    padding: 48px var(--jv-space-5) var(--jv-space-5);
    overflow: visible;
    border-radius: 0;
    background: none;
    box-shadow: none;
    text-align: center;
    isolation: auto;
  }

  @include bp.down(tablet) {
    gap: var(--jv-space-5);
    padding: var(--jv-space-5) var(--jv-space-4) var(--jv-space-4);
  }
}

.jv-login__backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

.jv-login__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.55;
  animation: jv-login-drift 18s ease-in-out infinite alternate;

  &--a {
    top: -20%;
    left: -10%;
    width: 460px;
    height: 460px;
    background: radial-gradient(circle, $brand, transparent 70%);
  }

  &--b {
    right: -12%;
    bottom: 10%;
    width: 380px;
    height: 380px;
    background: radial-gradient(circle, fade($pink, 70%), transparent 70%);
    animation-duration: 22s;
    animation-direction: alternate-reverse;
  }

  &--c {
    bottom: -25%;
    left: 30%;
    width: 420px;
    height: 420px;
    background: radial-gradient(circle, fade($blue, 60%), transparent 70%);
    animation-duration: 26s;
  }
}

// The photo fills the lower right and dissolves upwards and to the left, behind the copy.
.jv-login__photo {
  position: absolute;
  inset: auto 0 0 auto;
  width: 60%;
  height: 78%;
  object-fit: cover;
  object-position: 52% 50%;
  opacity: 0;
  mask-image: linear-gradient(90deg, transparent 0%, black 55%), linear-gradient(0deg, black 35%, transparent 100%);
  mask-composite: intersect;
  mix-blend-mode: luminosity;
  transition: opacity 900ms ease;

  &.is-shown {
    opacity: 0.4;

    // Narrower visual: the bottles move under the feature rows, so the photo steps back.
    @media (width < 1280px) {
      opacity: 0.22;
    }
  }

  @include bp.down(laptop) {
    display: none;
  }
}

.jv-login__pattern {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(fade($white, 10%) 1px, transparent 1px);
  background-size: 22px 22px;
  mask-image: linear-gradient(180deg, black, transparent 80%);
}

.jv-login__brand {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;

  img {
    display: block;
    width: auto;
  }
}

.jv-login__chip {
  padding: 2px 10px;
  border: 1px solid fade($white, 18%);
  border-radius: 999px;
  background: fade($white, 8%);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.jv-login__story {
  max-width: 520px;
}

.jv-login__eyebrow {
  margin: 0 0 var(--jv-space-2);
  color: $lilac;
  font-size: var(--jv-font-size-xs);
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.jv-login__headline {
  margin: 0;
  font-size: clamp(28px, 3.2vw, 44px);
  font-weight: 700;
  line-height: 1.12;
  letter-spacing: -0.02em;

  @include bp.down(tablet) {
    font-size: 24px;
  }
}

.jv-login__accent {
  background: linear-gradient(90deg, #{$lilac}, #{$pink});
  background-clip: text;
  color: transparent;
}

.jv-login__features {
  display: grid;
  gap: var(--jv-space-2);
  margin: var(--jv-space-5) 0 0;
  padding: 0;
  list-style: none;

  @include bp.down(laptop) {
    display: none;
  }
}

.jv-login__feature {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  max-width: 380px;
  padding: 10px 14px;
  border: 1px solid fade($white, 12%);
  border-radius: var(--jv-radius-lg);
  background: fade($white, 6%);
  backdrop-filter: blur(10px);

  strong {
    display: block;
    font-size: var(--jv-font-size-sm);
  }

  span span {
    display: block;
    color: fade($white, 70%);
    font-size: var(--jv-font-size-xs);
  }
}

.jv-login__feature-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: linear-gradient(135deg, fade($lilac, 85%), fade($pink, 85%));
  box-shadow: 0 6px 16px -6px fade($pink, 70%);
  color: $ink;
}

.jv-login__copyright {
  margin: 0;
  color: fade($white, 55%);
  font-size: var(--jv-font-size-xs);

  @include bp.down(laptop) {
    display: none;
  }
}

// ---- Form panel --------------------------------------------------------------------------------------------------

.jv-login__panel {
  position: relative; // above the visual where the card overlaps it
  z-index: 1;
  display: grid;
  place-items: center;
  padding: var(--jv-space-5);

  // Soft brand glow behind the card (desktop; below laptop the dark page already frames it).
  &::before {
    position: absolute;
    top: 50%;
    left: 50%;
    z-index: -1;
    width: min(560px, 90%);
    aspect-ratio: 1;
    border-radius: 50%;
    background:
      radial-gradient(circle at 35% 40%, fade($lilac, 45%), transparent 60%),
      radial-gradient(circle at 70% 65%, fade($pink, 30%), transparent 60%);
    content: '';
    filter: blur(40px);
    transform: translate(-50%, -50%);

    @include bp.down(laptop) {
      display: none;
    }
  }

  @include bp.down(laptop) {
    place-items: start center;
    padding: 0 var(--jv-space-4) var(--jv-space-6);
  }
}

.jv-login__card {
  position: relative;
  width: 100%;
  max-width: 440px;
  padding: 44px 40px 32px;
  overflow: hidden;
  // Gradient hairline edge: white fill on the padding box, a lilac-to-pink gradient on the border box.
  border: 1px solid transparent;
  border-radius: 20px;
  background:
    linear-gradient(var(--jv-color-bg-surface), var(--jv-color-bg-surface)) padding-box,
    linear-gradient(140deg, fade($lilac, 90%), fade($white, 0%) 40%, fade($white, 0%) 60%, fade($pink, 70%)) border-box;
  box-shadow:
    0 1px 2px fade($ink, 6%),
    0 12px 24px -12px fade($ink-2, 18%),
    0 40px 80px -40px fade($ink-2, 45%);

  // Brand accent along the top edge.
  &::before {
    position: absolute;
    inset: 0 0 auto;
    height: 4px;
    background: linear-gradient(90deg, #{$ink-2}, #{$brand} 35%, #{$lilac} 70%, #{$pink});
    content: '';
  }

  @include bp.down(laptop) {
    max-width: 460px;
    padding: 36px var(--jv-space-5) var(--jv-space-5);
    box-shadow: 0 30px 70px -30px fade($ink, 90%);
  }

  @include bp.down(tablet) {
    padding: 32px var(--jv-space-4) var(--jv-space-4);
  }
}

.jv-login__title {
  margin: 0;
  color: var(--jv-color-text-strong);
  font-size: 30px;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.025em;
}

.jv-login__lead {
  margin: var(--jv-space-1) 0 var(--jv-space-5);
  color: var(--jv-color-text-muted);
}

.jv-login__form {
  display: grid;
  gap: var(--jv-space-4);
}

// Leading icon inside the field; the input makes room for it.
.jv-login__control {
  position: relative;
  display: block;

  // Softly filled until focused, then white with a brand edge and glow.
  :deep(.jv-input) {
    height: 46px;
    padding-left: 42px;
    border-color: fade($brand, 22%);
    border-radius: 12px;
    background: fade($lilac, 9%);
    transition:
      border-color var(--jv-motion-fast),
      box-shadow var(--jv-motion-fast),
      background-color var(--jv-motion-fast);

    &:hover:not(:focus) {
      border-color: fade($brand, 45%);
    }

    &:focus {
      border-color: $brand;
      background: var(--jv-color-bg-surface);
      box-shadow: 0 0 0 4px fade($brand, 16%);
    }
  }

  &:focus-within .jv-login__control-icon {
    color: $brand;
  }
}

.jv-login__control-icon {
  position: absolute;
  top: 50%;
  left: 14px;
  z-index: 1;
  color: var(--jv-color-text-muted);
  pointer-events: none;
  transform: translateY(-50%);
  transition: color var(--jv-motion-fast);
}

.jv-login__submit {
  width: 100%;
  height: 46px;
  margin-top: var(--jv-space-2);
  border: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, #{$brand}, #{$ink-2});
  box-shadow: 0 12px 24px -12px fade($brand, 90%);
  font-weight: 600;
  transition:
    transform var(--jv-motion-fast),
    box-shadow var(--jv-motion-fast),
    filter var(--jv-motion-fast);

  &:hover:not(:disabled) {
    box-shadow: 0 16px 28px -12px fade($brand, 100%);
    filter: brightness(1.12);
    transform: translateY(-1px);
  }

  &:active:not(:disabled) {
    transform: translateY(0);
  }

  &:hover .jv-login__submit-arrow {
    transform: translateX(3px);
  }
}

.jv-login__submit-arrow {
  transition: transform var(--jv-motion-fast);
}

.jv-login__help {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  justify-content: center;
  margin: var(--jv-space-5) 0 0;
  padding-top: var(--jv-space-4);
  border-top: 1px solid var(--jv-color-border);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
}

.jv-login__help-icon {
  flex: none;
  color: $brand;
}

// ---- Motion ------------------------------------------------------------------------------------------------------

.jv-login__rise {
  animation: jv-login-rise 600ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--i, 0) * 70ms);
}

@keyframes jv-login-rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

@keyframes jv-login-drift {
  to {
    transform: translate(50px, -40px) scale(1.15);
  }
}

@media (prefers-reduced-motion: reduce) {
  .jv-login__rise,
  .jv-login__glow {
    animation: none;
  }

  .jv-login__submit,
  .jv-login__submit-arrow,
  .jv-login__photo {
    transition: none;
  }
}

@media (forced-colors: active) {
  .jv-login__backdrop {
    display: none;
  }

  .jv-login__accent {
    color: CanvasText;
    background: none;
  }

  .jv-login__submit {
    border: 1px solid ButtonText;
  }
}
</style>

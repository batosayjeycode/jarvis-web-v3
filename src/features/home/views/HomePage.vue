<script setup lang="ts">
// Home (legacy view/home.vue, P3-PAGE-01 first step). One composition: a hero (brand gradient, drifting light,
// optional photo blended in, greeting, clock, shortcut tiles) and a content sheet that overlaps it (report directory
// with an account column). Only data the session already holds: KPI widgets wait for the product owner's endpoint
// list (roadmap B-03).
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { useSessionStore } from '@/app/session';
import { menuIcon } from '@/features/navigation';
import { UiEmptyState, UiHighlight, UiIcon, UiSearchInput } from '@/ui/primitives';
import HomeClock from '../components/HomeClock.vue';
import {
  HOME_PHOTO,
  avatarUrl,
  displayName,
  emailOf,
  filterDirectory,
  firstName,
  greeting,
  initials,
  profileFields,
  quickAccess,
  reportCount,
  reportDirectory,
  roleOf,
} from '../model/home';

const session = useSessionStore();
const user = computed(() => session.state.user);

const hello = computed(() => greeting(new Date().getHours()));
const first = computed(() => firstName(user.value));
const name = computed(() => displayName(user.value));
const email = computed(() => emailOf(user.value));
const role = computed(() => roleOf(user.value));
const picture = computed(() => avatarUrl(user.value));
const pictureFailed = ref(false);
// Email sits under the name; the role leads the details. A username equal to the shown name is not repeated.
const fields = computed(() =>
  profileFields(user.value).filter(
    (f) => f.label !== 'Email' && f.label !== 'Role' && !(f.label === 'Username' && f.value === name.value),
  ),
);

// The photo is optional: until public/img/home-showcase.jpg exists, the drifting light carries the hero.
const photoShown = ref(false);
const photoFailed = ref(false);

const tiles = computed(() => quickAccess(session.shortcuts));
const directory = computed(() => reportDirectory(session.sidebar));
const total = computed(() => reportCount(directory.value));
const search = ref('');
const shown = computed(() => filterDirectory(directory.value, search.value));
const shownCount = computed(() => reportCount(shown.value));

const countries = computed(() => session.countries);
const activeCountry = computed(() => countries.value.find((c) => c.code === session.state.activeCountry));
const stats = computed(() => [
  { label: 'Reports', value: total.value },
  { label: 'Sections', value: directory.value.length },
  { label: 'Countries', value: countries.value.length },
]);
</script>

<template>
  <div class="jv-home">
    <section class="jv-home__hero" aria-labelledby="jv-home-title">
      <div class="jv-home__backdrop" aria-hidden="true">
        <span class="jv-home__glow jv-home__glow--a" />
        <span class="jv-home__glow jv-home__glow--b" />
        <span class="jv-home__glow jv-home__glow--c" />
        <img
          v-if="!photoFailed"
          class="jv-home__photo"
          :class="{ 'is-shown': photoShown }"
          :src="HOME_PHOTO"
          alt=""
          @load="photoShown = true"
          @error="photoFailed = true"
        />
        <span class="jv-home__tint" :class="{ 'is-shown': photoShown }" />
        <span class="jv-home__pattern" />
      </div>

      <div class="jv-home__hero-main">
        <div class="jv-home__intro jv-home__rise">
          <p class="jv-home__eyebrow">
            <span class="jv-home__pulse" />Jarvis reporting<template v-if="activeCountry">
              · {{ activeCountry.name }}</template
            >
          </p>
          <h1 id="jv-home-title" class="jv-home__title">
            {{ hello
            }}<template v-if="first"
              >, <span class="jv-home__name-accent">{{ first }}</span></template
            >
          </h1>
          <p class="jv-home__lead">Everything you can open in Jarvis, one search away.</p>
          <ul class="jv-home__stats">
            <li v-for="s in stats" :key="s.label">
              <span class="jv-home__stat-value">{{ s.value }}</span>
              <span class="jv-home__stat-label">{{ s.label }}</span>
            </li>
          </ul>
        </div>
        <div class="jv-home__clock jv-home__rise" style="--i: 1">
          <HomeClock />
        </div>
      </div>

      <nav v-if="tiles.length" class="jv-home__quick" aria-labelledby="jv-home-quick">
        <h2 id="jv-home-quick" class="jv-home__quick-title">
          Quick access <span class="jv-home__quick-count">{{ tiles.length }}</span>
        </h2>
        <ul class="jv-home__tiles">
          <li v-for="(tile, i) in tiles" :key="tile.route" class="jv-home__rise" :style="{ '--i': i + 2 }">
            <RouterLink :to="tile.route" class="jv-home__tile">
              <span class="jv-home__tile-icon"><UiIcon :name="menuIcon(tile.sectionIcon)" :size="18" /></span>
              <span class="jv-home__tile-text">
                <span class="jv-home__tile-name">{{ tile.name }}</span>
                <span class="jv-home__tile-section">{{ tile.parent ?? tile.section }}</span>
              </span>
              <UiIcon class="jv-home__tile-go" name="chevron-right" />
            </RouterLink>
          </li>
        </ul>
      </nav>
    </section>

    <div class="jv-home__sheet">
      <section class="jv-home__reports" aria-labelledby="jv-home-reports">
        <header class="jv-home__reports-head">
          <h2 id="jv-home-reports" class="jv-home__h2">All reports</h2>
          <span class="jv-home__count" aria-live="polite">
            {{ search ? `${String(shownCount)} of ${String(total)}` : total }}
          </span>
          <div class="jv-home__search-wrap">
            <UiSearchInput
              v-model="search"
              class="jv-home__search"
              label="Find a report"
              placeholder="Find a report"
              :debounce="150"
            />
          </div>
        </header>
        <UiEmptyState v-if="!shown.length && search" @clear-filters="search = ''" />
        <p v-else-if="!directory.length" class="jv-home__none">No reports are available for your role.</p>
        <div v-else class="jv-home__directory">
          <section v-for="section in shown" :key="section.name" class="jv-home__section">
            <h3 class="jv-home__section-title">
              <span class="jv-home__section-icon"><UiIcon :name="menuIcon(section.icon)" :size="14" /></span>
              <UiHighlight :text="section.name" :query="search" />
              <span class="jv-home__section-count">{{ section.count }}</span>
            </h3>
            <template v-for="group in section.groups" :key="group.name ?? ''">
              <p v-if="group.name" class="jv-home__group"><UiHighlight :text="group.name" :query="search" /></p>
              <ul class="jv-home__links">
                <li v-for="link in group.links" :key="link.route">
                  <RouterLink :to="link.route" class="jv-home__link">
                    <UiHighlight :text="link.name" :query="search" />
                  </RouterLink>
                </li>
              </ul>
            </template>
          </section>
        </div>
      </section>

      <aside class="jv-home__side" aria-label="Your account">
        <section class="jv-home__block" aria-labelledby="jv-home-profile">
          <header class="jv-home__block-head">
            <h2 id="jv-home-profile" class="jv-home__h2">Profile</h2>
            <RouterLink to="/profile" class="jv-home__edit" aria-label="Edit profile">
              <UiIcon name="edit" :size="14" />
              Edit
            </RouterLink>
          </header>
          <div class="jv-home__who">
            <span class="jv-home__avatar-wrap">
              <img
                v-if="picture && !pictureFailed"
                class="jv-home__avatar"
                :src="picture"
                alt=""
                width="44"
                height="44"
                @error="pictureFailed = true"
              />
              <span v-else class="jv-home__avatar jv-home__avatar--initials" aria-hidden="true">{{
                initials(name)
              }}</span>
            </span>
            <div class="jv-home__who-text">
              <p class="jv-home__name" :title="name">{{ name || 'Signed in' }}</p>
              <p v-if="email" class="jv-home__email" :title="email">{{ email }}</p>
            </div>
          </div>
          <dl v-if="role || fields.length" class="jv-home__fields">
            <div v-if="role" class="jv-home__field">
              <dt>Role</dt>
              <dd class="jv-home__role">{{ role }}</dd>
            </div>
            <div v-for="field in fields" :key="field.label" class="jv-home__field">
              <dt>{{ field.label }}</dt>
              <dd>{{ field.value }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="countries.length" class="jv-home__block" aria-labelledby="jv-home-countries">
          <header class="jv-home__block-head">
            <h2 id="jv-home-countries" class="jv-home__h2">Country access</h2>
            <span class="jv-home__count">{{ countries.length }}</span>
          </header>
          <ul class="jv-home__countries">
            <li
              v-for="c in countries"
              :key="c.code"
              class="jv-home__country"
              :class="{ 'is-active': c.code === session.state.activeCountry }"
            >
              <span class="jv-home__country-code">{{ c.code.toUpperCase() }}</span>
              <span>{{ c.name }}</span>
              <span v-if="c.code === session.state.activeCountry" class="jv-home__country-now">Viewing</span>
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use '@/ui/tokens/breakpoints' as bp;

// Hero palette (theme tokens --jv-hero-*); translucent shades are mixed from them.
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

// ---------------------------------------------------------------- hero
.jv-home__hero {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: var(--jv-space-6) var(--jv-space-6) 72px;
  border-radius: var(--jv-radius-xl);
  background: linear-gradient(125deg, $ink 0%, $ink-2 55%, $brand 120%);
  color: $white;
  box-shadow: 0 24px 48px -28px fade($ink, 80%);

  @include bp.down(tablet) {
    padding: var(--jv-space-5) var(--jv-space-4) 64px;
  }
}

.jv-home__backdrop {
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

// Slow drifting light (aurora). Paused for reduced motion.
.jv-home__glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
  opacity: 0.55;
  animation: jv-home-drift 18s ease-in-out infinite alternate;

  &--a {
    top: -30%;
    right: 8%;
    width: 420px;
    height: 420px;
    background: radial-gradient(circle, $brand, transparent 70%);
  }

  &--b {
    right: -10%;
    bottom: -40%;
    width: 380px;
    height: 380px;
    background: radial-gradient(circle, $pink, transparent 70%);
    opacity: 0.35;
    animation-duration: 22s;
    animation-delay: -6s;
  }

  &--c {
    top: 20%;
    left: 35%;
    width: 300px;
    height: 300px;
    background: radial-gradient(circle, $blue, transparent 70%);
    opacity: 0.25;
    animation-duration: 26s;
    animation-delay: -12s;
  }
}

// Optional photo: fills the right side and dissolves into the gradient, toned to the palette.
.jv-home__photo {
  position: absolute;
  // Upper part of the hero only (the subject sits between the greeting and the clock, not behind the tiles); it
  // dissolves to the left and towards the tiles.
  inset: 0 0 auto auto;
  width: 62%;
  height: 72%;
  object-fit: cover;
  object-position: 40% 50%;
  opacity: 0;
  mask-image: linear-gradient(90deg, transparent 0%, black 45%), linear-gradient(180deg, black 55%, transparent 100%);
  mask-composite: intersect;
  mix-blend-mode: luminosity;
  transition: opacity 800ms ease;

  &.is-shown {
    opacity: 0.45;

    // Narrower hero: the subject comes closer to the text, so it steps back further.
    @media (width < 1200px) {
      opacity: 0.3;
    }
  }

  // Phones: a photo behind a single text column adds clutter, not depth; the drifting light stays.
  @include bp.down(tablet) {
    display: none;
  }
}

// Brand wash over the photo (only when there is one): keeps text and tiles readable on any picture.
.jv-home__tint {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, transparent 30%, fade($ink, 75%) 100%),
    linear-gradient(90deg, fade($ink, 60%) 20%, fade($ink-2, 45%) 60%, fade($brand, 30%));
  opacity: 0;
  transition: opacity 800ms ease;

  &.is-shown {
    opacity: 1;
  }

  @include bp.down(tablet) {
    display: none;
  }
}

// Fine dot grid for texture.
.jv-home__pattern {
  position: absolute;
  inset: 0;
  background-image: radial-gradient(fade($white, 8%) 1px, transparent 1px);
  background-size: 18px 18px;
  mask-image: linear-gradient(180deg, black, transparent 85%);
}

.jv-home__hero-main {
  display: flex;
  gap: var(--jv-space-6);
  align-items: center;
  justify-content: space-between;

  @include bp.down(tablet) {
    flex-direction: column;
    align-items: stretch;
  }
}

.jv-home__intro {
  max-width: 560px;
}

.jv-home__eyebrow {
  display: inline-flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin: 0 0 var(--jv-space-3);
  padding: 4px 12px 4px 10px;
  border: 1px solid fade($white, 14%);
  border-radius: 999px;
  background: fade($white, 6%);
  color: fade($white, 80%);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.jv-home__pulse {
  position: relative;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--jv-hero-live);

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background: inherit;
    animation: jv-home-pulse 2s ease-out infinite;
  }
}

.jv-home__title {
  margin: 0;
  color: $white; // global headings are dark
  font-size: clamp(28px, 3.2vw, 40px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.1;
}

.jv-home__name-accent {
  background: linear-gradient(90deg, $lilac, $pink);
  background-clip: text;
  color: transparent;
}

.jv-home__lead {
  margin: var(--jv-space-2) 0 0;
  color: fade($white, 70%);
  font-size: var(--jv-font-size-base);
}

.jv-home__stats {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-6);
  margin: var(--jv-space-5) 0 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    flex-direction: column;
    padding-left: var(--jv-space-3);
    border-left: 2px solid fade($lilac, 50%);
  }
}

.jv-home__stat-value {
  font-size: 26px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.jv-home__stat-label {
  color: fade($white, 60%);
  font-size: var(--jv-font-size-xs);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.jv-home__clock {
  flex: none;

  @include bp.down(tablet) {
    align-self: center;
  }
}

// Shortcut tiles: frosted glass on the hero.
.jv-home__quick {
  margin-top: var(--jv-space-6);
}

.jv-home__quick-title {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin: 0 0 var(--jv-space-3);
  color: fade($white, 70%);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.jv-home__quick-count {
  padding: 0 7px;
  border-radius: 999px;
  background: fade($white, 12%);
  color: $white;
  line-height: 18px;
}

.jv-home__tiles {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--jv-space-2);
  margin: 0;
  padding: 0;
  list-style: none;

  @include bp.down(tablet) {
    grid-template-columns: minmax(0, 1fr);
  }
}

.jv-home__tile {
  position: relative;
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  height: 100%;
  min-height: 58px;
  padding: var(--jv-space-2) var(--jv-space-3);
  border: 1px solid fade($white, 10%);
  border-radius: 12px;
  background: fade($white, 6%);
  color: $white;
  text-decoration: none;
  backdrop-filter: blur(10px);
  transition:
    transform var(--jv-motion-base) ease,
    background-color var(--jv-motion-base),
    border-color var(--jv-motion-base),
    box-shadow var(--jv-motion-base);

  &:hover,
  &:focus-visible {
    border-color: fade($lilac, 55%);
    background: fade($white, 12%);
    color: $white;
    text-decoration: none;
    box-shadow: 0 10px 24px -12px fade($pink, 60%);
    transform: translateY(-2px);

    .jv-home__tile-go {
      opacity: 1;
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid $lilac;
    outline-offset: 2px;
  }

  @include bp.down(tablet) {
    min-height: 46px;
  }
}

.jv-home__tile-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: linear-gradient(135deg, $brand, $pink);
  box-shadow: inset 0 1px 0 fade($white, 30%);

  @include bp.down(tablet) {
    width: 30px;
    height: 30px;
  }
}

.jv-home__tile-text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.jv-home__tile-name {
  display: -webkit-box;
  overflow: hidden;
  font-weight: 600;
  line-height: 1.3;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.jv-home__tile-section {
  overflow: hidden;
  color: fade($white, 60%);
  font-size: var(--jv-font-size-xs);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.jv-home__tile-go {
  flex: none;
  color: $lilac;
  opacity: 0;
  transform: translateX(-4px);
  transition:
    opacity var(--jv-motion-base),
    transform var(--jv-motion-base);
}

// ---------------------------------------------------------------- content sheet (overlaps the hero)
.jv-home__sheet {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  margin: -40px var(--jv-space-4) 0;
  overflow: hidden;
  border: 1px solid var(--jv-color-border-subtle);
  border-radius: var(--jv-radius-xl);
  background: var(--jv-color-bg-surface);
  box-shadow: 0 18px 40px -24px fade($ink, 45%);

  @media (width < 1200px) {
    grid-template-columns: minmax(0, 1fr);
  }

  @include bp.down(tablet) {
    margin: -40px var(--jv-space-2) 0;
  }
}

.jv-home__h2 {
  margin: 0;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: 600;
}

.jv-home__count {
  flex: none;
  min-width: 24px;
  height: 20px;
  padding: 0 var(--jv-space-2);
  border-radius: 999px;
  background: var(--jv-color-bg-muted);
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  line-height: 20px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.jv-home__reports {
  min-width: 0;
  padding: var(--jv-space-5);

  @include bp.down(tablet) {
    padding: var(--jv-space-4);
  }
}

.jv-home__reports-head {
  display: flex;
  flex-wrap: wrap;
  gap: var(--jv-space-2) var(--jv-space-3);
  align-items: center;
  margin-bottom: var(--jv-space-4);
}

.jv-home__search-wrap {
  margin-left: auto;

  @include bp.down(tablet) {
    flex-basis: 100%;
    margin-left: 0;
  }
}

.jv-home__search {
  width: 240px;

  @include bp.down(tablet) {
    width: 100%;
  }
}

// Newspaper columns: sections of different lengths pack without gaps.
.jv-home__directory {
  column-gap: var(--jv-space-5);
  columns: 220px;
}

.jv-home__section {
  break-inside: avoid;
  padding-bottom: var(--jv-space-4);
}

.jv-home__section-title {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  margin: 0 0 var(--jv-space-1);
  padding-bottom: var(--jv-space-2);
  border-bottom: 1px solid var(--jv-color-border-subtle);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: 600;
}

.jv-home__section-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 7px;
  background: linear-gradient(135deg, fade($brand, 14%), fade($pink, 16%));
  color: $brand;
}

.jv-home__section-count {
  margin-left: auto;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.jv-home__group {
  margin: var(--jv-space-2) 0 0;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.jv-home__links {
  margin: 0;
  padding: 0;
  list-style: none;
}

.jv-home__link {
  position: relative;
  display: block;
  margin: 0 calc(-1 * var(--jv-space-2));
  padding: 3px var(--jv-space-2) 3px var(--jv-space-3);
  border-radius: var(--jv-radius-md);
  color: var(--jv-color-text-primary);
  line-height: 1.5;
  text-decoration: none;
  transition:
    background-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  // Accent bar that grows in on hover.
  &::before {
    content: '';
    position: absolute;
    top: 6px;
    bottom: 6px;
    left: 4px;
    width: 2px;
    border-radius: 1px;
    background: linear-gradient($brand, $pink);
    transform: scaleY(0);
    transition: transform var(--jv-motion-fast);
  }

  &:hover {
    background: var(--jv-color-bg-subtle);
    color: $brand;
    text-decoration: none;

    &::before {
      transform: none;
    }
  }
}

.jv-home__none {
  margin: 0;
  color: var(--jv-color-text-muted);
}

// Account column: same sheet, tinted.
.jv-home__side {
  display: flex;
  flex-direction: column;
  border-left: 1px solid var(--jv-color-border-subtle);
  background: linear-gradient(180deg, fade($brand, 6%), fade($pink, 3%) 60%, transparent);

  @media (width < 1200px) {
    flex-direction: row;
    border-top: 1px solid var(--jv-color-border-subtle);
    border-left: 0;

    > * {
      flex: 1;
    }
  }

  @include bp.down(tablet) {
    flex-direction: column;
  }
}

.jv-home__block {
  padding: var(--jv-space-5);

  & + & {
    border-top: 1px solid var(--jv-color-border-subtle);

    @media (768px <= width < 1200px) {
      border-top: 0;
      border-left: 1px solid var(--jv-color-border-subtle);
    }
  }

  @include bp.down(tablet) {
    padding: var(--jv-space-4);
  }
}

.jv-home__block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--jv-space-3);
}

.jv-home__edit {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  height: 28px;
  padding: 0 10px;
  border: 1px solid var(--jv-color-border);
  border-radius: var(--jv-radius-sm);
  background: var(--jv-color-bg-surface);
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-xs);
  font-weight: 500;
  text-decoration: none;
  transition:
    border-color var(--jv-motion-fast),
    color var(--jv-motion-fast);

  &:hover {
    border-color: var(--jv-color-border-hover);
    color: $brand;
  }
}
// Identity: avatar and name/email on one centred line.
.jv-home__who {
  display: flex;
  gap: var(--jv-space-3);
  align-items: center;
  min-width: 0;
}
.jv-home__avatar-wrap {
  flex: none;
  border-radius: 50%;
  box-shadow: 0 0 0 3px fade($brand, 14%);
}
.jv-home__avatar {
  display: block;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;

  &--initials {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: $brand;
    color: $white;
    font-size: var(--jv-font-size-sm);
    font-weight: 600;
    letter-spacing: 0.02em;
  }
}
.jv-home__who-text {
  display: grid;
  gap: 2px;
  min-width: 0;

  p {
    margin: 0;
  }
}
.jv-home__name {
  overflow: hidden;
  color: var(--jv-color-text-strong);
  font-size: var(--jv-font-size-base);
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.jv-home__email {
  overflow: hidden;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-sm);
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}
// Details: label above value, hairline between rows, inside one soft panel.
.jv-home__fields {
  margin: var(--jv-space-4) 0 0;
  border: 1px solid var(--jv-color-border-subtle);
  border-radius: var(--jv-radius-md);
  background: var(--jv-color-bg-surface);
}
.jv-home__field {
  display: grid;
  gap: 2px;
  padding: 10px var(--jv-space-3);

  & + & {
    border-top: 1px solid var(--jv-color-border-subtle);
  }

  dt {
    color: var(--jv-color-text-muted);
    font-size: var(--jv-font-size-xs);
    font-weight: 500;
  }

  dd {
    margin: 0;
    color: var(--jv-color-text-strong);
    font-size: var(--jv-font-size-sm);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
}

.jv-home__countries {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.jv-home__country {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  padding: 6px var(--jv-space-2);
  border-radius: 8px;
  font-size: var(--jv-font-size-sm);

  &.is-active {
    background: var(--jv-color-bg-surface);
    font-weight: 600;
    box-shadow: 0 1px 3px fade($ink, 12%);
  }
}

.jv-home__country-code {
  min-width: 28px;
  color: var(--jv-color-text-muted);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;
}

.jv-home__country-now {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  margin-left: auto;
  color: var(--jv-color-text-success);
  font-size: var(--jv-font-size-xs);
  font-weight: 600;

  &::before {
    content: '';
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentcolor;
  }
}

// ---------------------------------------------------------------- motion
.jv-home__rise {
  animation: jv-home-rise 600ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
  animation-delay: calc(var(--i, 0) * 50ms);
}

@keyframes jv-home-rise {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
}

@keyframes jv-home-drift {
  to {
    transform: translate(-60px, 40px) scale(1.15);
  }
}

@keyframes jv-home-pulse {
  to {
    opacity: 0;
    transform: scale(2.6);
  }
}

@media (prefers-reduced-motion: reduce) {
  .jv-home__rise,
  .jv-home__glow,
  .jv-home__pulse::after {
    animation: none;
  }

  .jv-home__tile,
  .jv-home__tile-go,
  .jv-home__link,
  .jv-home__link::before,
  .jv-home__photo,
  .jv-home__tint {
    transition: none;
  }

  .jv-home__tile:hover {
    transform: none;
  }
}

@media (forced-colors: active) {
  .jv-home__name-accent {
    background: none;
    color: CanvasText;
  }
}
</style>

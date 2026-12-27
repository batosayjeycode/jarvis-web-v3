<script setup lang="ts">
// Home clock (legacy component/digital-clock.vue, redesigned): device time, updated every second. A ring of 60 ticks
// lights up as the minute passes, the time sits in the middle, and a bar shows how much of the day has gone.
// Screen readers get the date and time when they reach it; ticks are not announced (no live region).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { clockDate, clockTime, dayProgress } from '../model/home';

const now = ref(new Date());
let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
  timer = setInterval(() => {
    now.value = new Date();
  }, 1000);
});
onBeforeUnmount(() => {
  clearInterval(timer);
});

const time = computed(() => clockTime(now.value));
const hhmm = computed(() => time.value.slice(0, 5));
const ss = computed(() => time.value.slice(6));
const second = computed(() => now.value.getSeconds());
const day = computed(() => dayProgress(now.value));
// "Monday, 28 December 2026" → ["Monday", "28 December 2026"]: two short lines fit inside the ring.
const dateParts = computed(() => {
  const [weekday = '', rest = ''] = clockDate(now.value).split(', ');
  return [weekday, rest] as const;
});

const R = 92;
const ticks = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
  const long = i % 5 === 0;
  const r1 = long ? R - 11 : R - 7;
  return {
    i,
    x1: 110 + r1 * Math.cos(a),
    y1: 110 + r1 * Math.sin(a),
    x2: 110 + R * Math.cos(a),
    y2: 110 + R * Math.sin(a),
    long,
  };
});
</script>

<template>
  <div class="home-clock">
    <div class="home-clock__dial">
      <svg class="home-clock__ring" viewBox="0 0 220 220" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="home-clock-glow" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" class="home-clock__stop-a" />
            <stop offset="1" class="home-clock__stop-b" />
          </linearGradient>
        </defs>
        <circle class="home-clock__track" cx="110" cy="110" r="102" />
        <line
          v-for="t in ticks"
          :key="t.i"
          class="home-clock__tick"
          :class="{ 'is-long': t.long, 'is-lit': t.i <= second, 'is-now': t.i === second }"
          :x1="t.x1"
          :y1="t.y1"
          :x2="t.x2"
          :y2="t.y2"
        />
      </svg>
      <div class="home-clock__face">
        <time class="home-clock__time" :datetime="now.toISOString()">
          <span class="home-clock__hhmm"
            >{{ hhmm.slice(0, 2) }}<span class="home-clock__colon">:</span>{{ hhmm.slice(3) }}</span
          >
          <span class="home-clock__ss">{{ ss }}</span>
        </time>
        <span class="home-clock__date">
          <span class="home-clock__weekday">{{ dateParts[0] }}</span>
          <span>{{ dateParts[1] }}</span>
        </span>
      </div>
    </div>
    <div class="home-clock__day">
      <span class="home-clock__day-label">Day progress</span>
      <span class="home-clock__day-bar"><span :style="{ width: `${String(day)}%` }" /></span>
      <span class="home-clock__day-value">{{ day }}%</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
$white: var(--jv-hero-text);
$lilac: var(--jv-hero-lilac);
$pink: var(--jv-hero-pink);
$ink: var(--jv-hero-ink);

@function fade($color, $amount) {
  @return color-mix(in srgb, #{$color} #{$amount}, transparent);
}

// Lighter tints of the hero lilac/pink for the digits.
@function tint($color, $amount) {
  @return color-mix(in srgb, #{$color} #{$amount}, #{$white});
}

.home-clock__stop-a {
  stop-color: $lilac;
}

.home-clock__stop-b {
  stop-color: $pink;
}

.home-clock {
  display: flex;
  flex-direction: column;
  gap: var(--jv-space-3);
  align-items: center;
  color: $white;
}

.home-clock__dial {
  position: relative;
  width: 232px;
  aspect-ratio: 1;
  border-radius: 50%;
  // Frosted disc over the photo/backdrop.
  background: radial-gradient(circle at 30% 25%, fade($white, 16%), fade($white, 4%) 60%);
  box-shadow:
    inset 0 1px 0 fade($white, 25%),
    0 20px 50px -12px fade($ink, 70%);
  backdrop-filter: blur(14px);
}

.home-clock__ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.home-clock__track {
  fill: none;
  stroke: fade($white, 10%);
  stroke-width: 1;
}

.home-clock__tick {
  stroke: fade($white, 18%);
  stroke-width: 2;
  stroke-linecap: round;
  transition: stroke 300ms ease;

  &.is-long {
    stroke: fade($white, 32%);
    stroke-width: 2.5;
  }

  &.is-lit {
    stroke: url('#home-clock-glow');
  }

  &.is-now {
    stroke: $white;
    stroke-width: 3.5;
    filter: drop-shadow(0 0 4px #{$pink});
  }
}

.home-clock__face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.home-clock__time {
  display: flex;
  align-items: baseline;
  gap: 4px;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.home-clock__hhmm {
  background: linear-gradient(180deg, #{$white} 30%, #{tint($lilac, 35%)});
  background-clip: text;
  color: transparent;
  font-size: 46px;
  font-weight: 300;
  letter-spacing: -0.02em;
}

.home-clock__colon {
  display: inline-block;
  margin: 0 1px;
  // Its own colour: an inline-block does not take the digits' clipped gradient.
  color: tint($lilac, 25%);
  animation: home-clock-blink 2s steps(1) infinite;
}

.home-clock__ss {
  color: tint($pink, 70%);
  font-size: 16px;
  font-weight: 500;
}

.home-clock__date {
  // Two short lines (weekday, then date) so the text stays inside the tick ring.
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: center;
  max-width: 150px;
  margin-top: 10px;
  color: fade($white, 72%);
  font-size: var(--jv-font-size-xs);
  letter-spacing: 0.02em;
  line-height: 1.3;
  text-align: center;
}

.home-clock__weekday {
  color: tint($lilac, 45%);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.home-clock__day {
  display: flex;
  gap: var(--jv-space-2);
  align-items: center;
  width: 232px;
  color: fade($white, 72%);
  font-size: var(--jv-font-size-xs);
}

.home-clock__day-label {
  white-space: nowrap;
}

.home-clock__day-bar {
  flex: 1;
  height: 4px;
  overflow: hidden;
  border-radius: 2px;
  background: fade($white, 14%);

  span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: linear-gradient(90deg, #{$lilac}, #{$pink});
    transition: width 1s linear;
  }
}

.home-clock__day-value {
  min-width: 32px;
  color: $white;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

@keyframes home-clock-blink {
  50% {
    opacity: 0.35;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-clock__colon {
    animation: none;
  }

  .home-clock__tick,
  .home-clock__day-bar span {
    transition: none;
  }
}

@media (forced-colors: active) {
  .home-clock__hhmm {
    background: none;
    color: CanvasText;
  }
}
</style>

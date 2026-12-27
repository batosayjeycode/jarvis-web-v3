// jsdom gaps that Reka UI (floating-ui, pointer handling) relies on. Behaviour-free stand-ins,
// installed only where jsdom lacks the API.
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const stubs: [object, string, unknown][] = [
  [globalThis, 'ResizeObserver', ResizeObserverStub],
  [Element.prototype, 'hasPointerCapture', (): boolean => false],
  [Element.prototype, 'releasePointerCapture', (): void => undefined],
  [Element.prototype, 'setPointerCapture', (): void => undefined],
  [Element.prototype, 'scrollIntoView', (): void => undefined],
];
for (const [target, key, value] of stubs) {
  if (!(key in target)) Object.defineProperty(target, key, { value, configurable: true, writable: true });
}

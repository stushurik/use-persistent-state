// Most tests run in the default (deprecated) 'legacy' emptyValues mode on
// purpose. Keep its one-time deprecation warning out of the test output;
// src/emptyValues.spec.ts asserts on the warning itself.
const originalWarn = console.warn;

console.warn = (...args) => {
  if (
    typeof args[0] === 'string' &&
    args[0].startsWith("[use-persistent-state] The 'legacy' emptyValues mode")
  ) {
    return;
  }

  originalWarn(...args);
};

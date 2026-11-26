// F2: ejecutar trabajo no urgente cuando el navegador está libre (con plan B para Safari, que no tiene requestIdleCallback).
type Ric = (cb: () => void, o?: { timeout: number }) => number;
const ric: Ric = (globalThis as { requestIdleCallback?: Ric }).requestIdleCallback?.bind(globalThis) ?? ((cb) => setTimeout(cb, 300) as unknown as number);
const cic: (id: number) => void = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.bind(globalThis) ?? ((id) => clearTimeout(id));
export const enReposo = (fn: () => void, timeout = 2500) => ric(fn, { timeout });
export const cancelarReposo = (id: number) => cic(id);

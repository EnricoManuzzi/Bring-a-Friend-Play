// Load a classic script once and resolve with a global it defines.
const loading = new Map();

export function loadScript(src, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  if (!loading.has(src)) {
    loading.set(src, new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = new URL(src, import.meta.url).href;
      el.onload = () => (globalThis[globalName] ? resolve(globalThis[globalName]) : reject(new Error(`${globalName} missing`)));
      el.onerror = () => {
        loading.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      document.head.append(el);
    }));
  }
  return loading.get(src);
}

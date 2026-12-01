(function (root) {
  'use strict';

  const source = typeof document === 'undefined' ? null : document.currentScript?.src;
  const config = root.PlannerFeatureBundles;
  const resources = new Map();
  const readyGroups = new Set();
  let engineReady = typeof root.BeanValueEngine?.systems === 'function';
  let enginePending;
  root.BeanValueEngine ||= {};

  function load(file, kind) {
    if (resources.has(file)) return resources.get(file);
    const promise = new Promise((resolve, reject) => {
      const url = new URL(file, source || document.baseURI);
      if (source) url.search = new URL(source).search;
      const isScript = kind === 'script';
      const element = document.createElement(isScript ? 'script' : 'link');
      if (isScript) {
        element.src = url.href;
      } else {
        element.rel = 'stylesheet';
        element.href = url.href;
      }
      element.onload = resolve;
      element.onerror = () => {
        element.remove();
        reject(new Error(isScript ? 'Account tools could not load. Please retry.' : 'Page styles could not load. Please retry.'));
      };
      document.head.appendChild(element);
    }).catch(error => {
      resources.delete(file);
      throw error;
    });
    resources.set(file, promise);
    return promise;
  }

  function groups(page) {
    if (!config) return [];
    return Object.hasOwn(config.routes, page) ? config.routes[page] : config.defaultGroups;
  }

  async function loadGroup(name) {
    if (readyGroups.has(name)) return;
    const { js, css, requires } = config.bundles[name];
    const script = requires ? Promise.all(requires.map(loadGroup)).then(() => load(js, 'script')) : load(js, 'script');
    await Promise.all([script, css && load(css, 'style')]);
    readyGroups.add(name);
  }

  const toolsReady = page => groups(page).every(name => readyGroups.has(name));
  const loadTools = page => Promise.all(groups(page).map(loadGroup));

  function loadEngine() {
    if (!engineReady && !enginePending) {
      enginePending = load('beanstalk-engine.js', 'script').then(() => load('decoder-cache.js', 'script'))
        .then(() => { engineReady = true; }).catch(error => {
          enginePending = null;
          throw error;
        });
    }
    return Promise.all([enginePending, loadTools('import')]);
  }

  root.PlannerFeatures = { toolsReady, loadTools, engineReady: () => engineReady && toolsReady('import'), loadEngine };
})(typeof window !== 'undefined' ? window : globalThis);

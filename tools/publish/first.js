// In the head of the published page: the model of the chosen robot is asked for together with the scripts; the physics and the field, two thirds of all bytes, right after them.
(() => {
  const models = __MODELS__, ask = (as, path) => { const l = document.createElement('link'); l.rel = 'preload'; l.as = as; l.crossOrigin = ''; l.href = './' + path; document.head.append(l); return l; };
  let robot; try { robot = JSON.parse(localStorage.getItem('biobuzz-drive.v1')).robot; } catch {}
  const small = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1 && innerWidth < 1100 && matchMedia('(any-pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 560; // as in src/ui/store.js (isTouch) and main.js
  const model = models[robot] || models.__STARTER__, first = [...document.querySelectorAll('link[rel=modulepreload]')]; if (model) first.push(ask('fetch', model[small ? 1 : 0]));
  let left = first.length; const done = () => { if (!--left) for (const p of __LATER__) ask('fetch', p); }; for (const l of first) l.onload = l.onerror = done;
})();

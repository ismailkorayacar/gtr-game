/* Garaj sahnesinin ortak yardımcıları */
'use strict';
const TAU = Math.PI * 2, clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V3 = THREE.Vector3, C3 = (r, g, b) => new THREE.Color().setRGB(r, g, b), DAY = false, U = { uCar: { value: new THREE.Vector4() } };

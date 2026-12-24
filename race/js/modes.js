/* Mod kuralları: drift, traffic (kariyer, sprint), ta (süre + kontrol noktası), time (ralli, tur), race (rakipli), free (ısınma) */
'use strict';
const RULE = { drift: { ic: 'DP', dmg: 0 }, traffic: { ic: 'P', dmg: .5, tr: 1 }, ta: { ic: 'P', dmg: CFG.map === 'col' ? 0 : .5, tr: 1, cp: 1 }, time: { ic: 'SÜRE', dmg: .5 }, race: { ic: 'SIRA', dmg: .22 }, free: { ic: 'KM', dmg: 0 } }[CFG.mode];

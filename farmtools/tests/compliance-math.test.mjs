import test from 'node:test';import assert from 'node:assert/strict';import '../compliance/logic.js';const C=globalThis.FarmCompliance;const near=(a,b)=>assert.ok(Math.abs(a-b)<.01,`${a} != ${b}`);
test('N need transparently subtracts Nmin, credits and prior application',()=>{const r=C.calcNeed({culture:'winterweizen',yieldValue:80,nmin:40,previousOrganicN:100,preCropCredit:20,alreadyAppliedN:30});near(r.remaining,130)});
test('yield adjustment for grain follows table step',()=>near(C.calcNeed({culture:'winterweizen',yieldValue:90}).yieldAdjustment,10));
test('frozen soil is never approved',()=>assert.equal(C.checkFertilization({date:'2026-08-11',fertilizer:'mineraldunger',land:'acker',frozen:true}).status,'no'));
test('grassland November ban is found',()=>assert.equal(C.checkFertilization({date:'2026-11-01',fertilizer:'rindergaulle',land:'gruenland'}).status,'no'));
test('compost winter ban is found',()=>assert.equal(C.checkFertilization({date:'2026-12-01',fertilizer:'kompost',land:'acker'}).status,'no'));
test('regional shift avoids false legal decision',()=>assert.equal(C.checkFertilization({date:'2026-08-11',fertilizer:'mineraldunger',land:'acker',regionShift:true}).status,'unknown'));
test('missing PSM evidence remains indeterminate',()=>assert.equal(C.psmResult({product:'Test',culture:'winterweizen'}).status,'unknown'));

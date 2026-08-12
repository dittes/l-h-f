(function(root){
  'use strict';
  const M={
    parseNumber(value){return Number(String(value??'').trim().replace(/\s/g,'').replace(',','.'))},
    parseTime(value){const s=String(value??'').trim().replace(',','.');if(s.includes(':')){const [m,sec='0']=s.split(':').map(Number);return m+sec/60}return Number(s)},
    flowFromTankTime(volumeM3,minutes){return volumeM3/minutes},
    targetSpeed(flowM3Min,rateM3Ha,widthM){return flowM3Min*600/(rateM3Ha*widthM)},
    applicationRate(flowM3Min,speedKmh,widthM){return flowM3Min*600/(speedKmh*widthM)},
    tankCoverage(volumeM3,rateM3Ha){return volumeM3/rateM3Ha},
    tankDistance(coverageHa,widthM){return coverageHa*10000/widthM},
    fieldRequirement(areaHa,rateM3Ha){return areaHa*rateM3Ha},
    tankLoads(requirementM3,volumeM3){return requirementM3/volumeM3},
    fieldCapacity(speedKmh,widthM){return speedKmh*widthM/10},
    requiredFlow(speedKmh,widthM,rateM3Ha){return speedKmh*widthM*rateM3Ha/600},
    haversine(a,b){const R=6371000,toRad=n=>n*Math.PI/180,dLat=toRad(b.lat-a.lat),dLon=toRad(b.lon-a.lon),x=Math.sin(dLat/2)**2+Math.cos(toRad(a.lat))*Math.cos(toRad(b.lat))*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(x))},
    smoothSpeed(values,size=5){const v=values.slice(-size).filter(Number.isFinite);if(!v.length)return NaN;const sorted=[...v].sort((a,b)=>a-b);if(v.length>=5){sorted.shift();sorted.pop()}return sorted.reduce((a,b)=>a+b,0)/sorted.length}
  };root.SlurryMath=M;
})(globalThis);

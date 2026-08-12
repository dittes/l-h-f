(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.HectareMath=api})(typeof globalThis!=='undefined'?globalThis:this,function(){
  const EARTH_RADIUS=6371008.8;
  const parseNumber=value=>{const number=Number(String(value??'').trim().replace(/\s/g,'').replace(',','.'));return Number.isFinite(number)?number:NaN};
  const haversine=(a,b,c,d)=>{const lat1=typeof a==='object'?a.lat:a,lon1=typeof a==='object'?a.lon:b,lat2=typeof a==='object'?b.lat:c,lon2=typeof a==='object'?b.lon:d;const r=Math.PI/180,dl=(lat2-lat1)*r,do_=(lon2-lon1)*r;const x=Math.sin(dl/2)**2+Math.cos(lat1*r)*Math.cos(lat2*r)*Math.sin(do_/2)**2;return 2*EARTH_RADIUS*Math.asin(Math.min(1,Math.sqrt(x)))};
  const areaFromDistance=(meters,width)=>meters*width/10000;
  const capacity=(width,speed)=>width*speed/10;
  const effectiveCapacity=(width,speed,efficiency)=>capacity(width,speed)*efficiency/100;
  const distancePerHa=width=>10000/width;
  const timeForArea=(area,haPerHour)=>area/haPerHour;
  const smoothSpeed=values=>{const usable=values.filter(Number.isFinite).slice(-5);return usable.length?usable.reduce((sum,value)=>sum+value,0)/usable.length:0};
  const validateGpsPoint=(previous,next,paused=false)=>{if(paused)return{accepted:false,reason:'paused',distance:0,speed:0};if(!previous)return{accepted:false,reason:'first',distance:0,speed:0};if((next.accuracy??0)>30)return{accepted:false,reason:'accuracy',distance:0,speed:0};const dt=Math.max(0,(next.timestamp-previous.timestamp)/1000),distance=haversine(previous,next);if(!dt)return{accepted:false,reason:'time',distance:0,speed:0};const speed=distance/dt*3.6;if(speed>180)return{accepted:false,reason:'jump',distance:0,speed};const accuracy=Math.max(previous.accuracy||0,next.accuracy||0);if(speed<1&&distance<=Math.max(2,accuracy*.6))return{accepted:false,reason:'stationary',distance:0,speed};return{accepted:true,reason:'ok',distance,speed};};
  const polygonArea=points=>{if(!Array.isArray(points)||points.length<3)return 0;const lat0=points.reduce((sum,p)=>sum+p.lat,0)/points.length*Math.PI/180;const projected=points.map(p=>({x:EARTH_RADIUS*p.lon*Math.PI/180*Math.cos(lat0),y:EARTH_RADIUS*p.lat*Math.PI/180}));let sum=0;for(let i=0;i<projected.length;i++){const a=projected[i],b=projected[(i+1)%projected.length];sum+=a.x*b.y-b.x*a.y}return Math.abs(sum)/2};
  const perimeter=points=>points.length<2?0:points.reduce((sum,p,i)=>sum+haversine(p,points[(i+1)%points.length]),0);
  return{parseNumber,haversine,areaFromDistance,capacity,effectiveCapacity,distancePerHa,timeForArea,smoothSpeed,validateGpsPoint,polygonArea,perimeter};
});

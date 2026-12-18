// Short one-shots only. No music, downloads or continuous audio graph.
// The sound generator has its own seed so it never consumes a gameplay roll.
const tones={
 // seconds, pad resonance, body, snap, scrape
 snap:[.16,157,.19,.16,.07],
 throw:[.22,106,.035,.01,.09],
 catch:[.22,126,.16,.21,.05],
 glance:[.26,93,.21,.14,.10],
 hit:[.47,72,.34,.22,.18],
 land:[.43,61,.26,.05,.18]
};
const tau=2*Math.PI;
export function fieldSamples(kind,rate){
 let seed=90182;
 const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1);
 const crowd=kind==='touchdown',voice=tones[kind]||tones.snap;
 const [seconds,hz,body,click,brush]=voice;
 const samples=new Float32Array(Math.ceil((crowd?2.65:seconds)*rate));
 let bass=0,mid=0,air=0,phase=0;
 const cutoff=h=>1-Math.exp(-tau*h/rate);
 const low=cutoff(240),band=cutoff(crowd?1160:1650),high=cutoff(crowd?3150:4900);
 for(let i=0;i<samples.length;i++){
  const n=noise(),t=i/rate;
  bass+=low*(n-bass);mid+=band*(n-mid);air+=high*(n-air);
  if(crowd){
   const swell=Math.min(1,t/.21)*(1-Math.max(0,(t-1.03)/1.62))**2;
   const roar=1+.12*Math.sin(t*8)+.06*Math.sin(t*23);
   samples[i]=swell*roar*(bass*.23+(mid-bass)*.18+(air-mid)*.043);
  }else{
   const u=t/seconds,decay=(1-u)**2;
   phase+=tau*hz*(.68+.76*(1-u)**6)/rate;
   const thump=(Math.sin(phase)+.4*bass)*body*Math.min(1,t/.006)*decay;
   const crack=click*(n+.45*air)*(1-u)**18;
   const texture=brush*(mid+.3*air)*4*u*decay;
   samples[i]=thump+crack+texture;
  }
 }
 return samples;
}

// Cache each clip on its context. Repeated hits can overlap without allocations
// for new PCM data. The effect envelopes decay to silence.
const buffers=new WeakMap();
export function playFieldSound(context,kind){
 let bank=buffers.get(context);
 if(!bank){bank=new Map();buffers.set(context,bank)}
 let clip=bank.get(kind);
 if(!clip){
  const rate=24000,samples=fieldSamples(kind,rate);
  clip=context.createBuffer(1,samples.length,rate);clip.getChannelData(0).set(samples);
  bank.set(kind,clip);
 }
 const source=context.createBufferSource();
 source.buffer=clip;source.connect(context.destination);source.start(context.currentTime);
}

// Short one-shots only. No music, downloads or continuous audio graph.
// The sound generator has its own seed so it never consumes a gameplay roll.
const tones={
 // seconds, pad resonance, body, snap, scrape
 cleat:[.13,94,.083,.037,.067],
 cut:[.20,106,.107,.057,.10],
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
 if(kind==='whistle'){
  // A short, distant referee whistle after the pads, with a quiet reflection.
  const out=new Float32Array(Math.ceil(rate*.62));
  for(let i=0;i<out.length;i++){
   const t=i/rate-.115;
   if(t<0)continue;
   const envelope=Math.min(1,t/.025)*Math.max(0,1-(t/.35)**3);
   const phase=tau*(2080*t+2*Math.sin(33*t)+.045*noise());
   const signal=.029*(Math.sin(phase)+.51*Math.sin(phase*1.042))*envelope;
   out[i]=signal+(out[i-Math.floor(rate*.09)]||0)*.23;
  }
  return out;
 }
 // The lower bowl reacts as the carrier passes the sticks, then the
 // stands join the breakaway. Shape a few distant voices within the roar.
 const chain=kind==='chains',rush=kind==='breakaway';
 const crowd=kind==='touchdown'||chain||rush,voice=tones[kind]||tones.snap;
 const [seconds,hz,body,click,brush]=voice;
 // Print the stands into each cached one-shot. Build from the snap to a
 // louder intake on the throw, then leave room for the touchdown or tackle.
 const tail=kind==='snap' ? 2.45 : kind==='throw' ? 1.22 : kind==='hit' ? .88 : 0;
 const level=kind==='snap' ? .015 : kind==='throw' ? .028 : .022;
 const cheer=chain?2.9:rush?3.6:2.65,levelCrowd=chain?.36:rush?.55:1;
 const samples=new Float32Array(Math.ceil((crowd?cheer:tail||seconds)*rate));
 let bass=0,mid=0,air=0,phase=0;
 const cutoff=h=>1-Math.exp(-tau*h/rate);
 const low=cutoff(240),band=cutoff(crowd?1160:1650),high=cutoff(crowd?3150:4900);
 for(let i=0;i<samples.length;i++){
  const n=noise(),t=i/rate;
  bass+=low*(n-bass);mid+=band*(n-mid);air+=high*(n-air);
  if(crowd){
   const swell=Math.min(1,t/(chain?.36:.21))*Math.min(1,(cheer-t)/(cheer*.55))**2;
   const roar=1+.12*Math.sin(t*8)+.06*Math.sin(t*23);
   const chant=.17*Math.sin(4.3*t)+.08*Math.sin(11*t);
   const voices=(mid-bass)*(.17+.026*Math.sin(tau*355*t+chant))+
    bass*(.24+.054*Math.sin(tau*505*t+.56*chant))+(air-mid)*.042;
   samples[i]=swell*roar*voices*levelCrowd;
  }else if(t<seconds){
   const u=t/seconds,decay=(1-u)**2;
   phase+=tau*hz*(.68+.76*(1-u)**6)/rate;
   const thump=(Math.sin(phase)+.4*bass)*body*Math.min(1,t/.006)*decay;
   const crack=click*(n+.45*air)*(1-u)**18;
   const texture=brush*(mid+.3*air)*4*u*decay;
   samples[i]=thump+crack+texture;
  }
  if(tail){
   const u=t/tail;
   const swell=Math.min(1,t/.24)*Math.min(1,(1-u)*2.6);
   const seats=1+.17*Math.sin(7*t)+.08*Math.sin(17*t);
   samples[i]+=level*swell*seats*(bass*.72+mid*.36);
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

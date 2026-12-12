import * as E from './engine';
for (const lvl of [60,100,150]) { const p=E.paramsForLevel(lvl); let b=0,ms=0,ex=0,fill=0,n=0,relaxed=0,solved=0;
 for(let i=0;i<10;i++){const t=performance.now(); const lv=E.generate(lvl,1000+i*7919); ms+=performance.now()-t; b+=lv.blocks.length; fill+=lv.meta.fill; if(lv.meta.attempts>30)relaxed++; const s=E.solve(lv,250); if(s.solved){solved++;ex+=s.macroMoves-lv.blocks.length}; n++}
 console.log(lvl,'target',p.nBlocks,'avg blocks',b/n,'fill',(fill/n).toFixed(2),'ms',(ms/n).toFixed(0),'relaxed',relaxed,'extra',solved?(ex/solved).toFixed(1):'-', E.verify(E.generate(lvl,5)).ok) }

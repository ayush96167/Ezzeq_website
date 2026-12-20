// An open acoustic scene with animated wavefronts. Canvas coordinates are
// CSS pixels so instrument shadows stay attached at every device pixel ratio.
export function theatre(canvas) {
 const ctx=canvas.getContext('2d');
 let w=0,h=0,dark=false;
 const TAU=Math.PI*2;
 function build(width,height){
   w=width;h=height;
   if(!w||!h)return;
   dark=document.documentElement.dataset.theme==='dark';
   const dpr=Math.min(devicePixelRatio,1.6);
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   ctx.setTransform(dpr,0,0,dpr,0,0);
 }
 function paint(nodes,active,time,playing,angle,tilt,opts={}){
   if(!w||!h)return;
   if(dark!==(document.documentElement.dataset.theme==='dark'))build(w,h);
   ctx.clearRect(0,0,w,h);
   const spread=opts.spread??.4;
   const beat=playing?(typeof opts.beat==='number'?opts.beat:Math.exp(-5*(time%.5))):0;
   ctx.save();
   // Multiple thin wavefronts travel across the stage with a perspective tilt.
   const cx=w*.5,cy=h*.5;
   for(let j=0;j<13;j++){
     const phase=(j/13+opts.rot*.055)%1;
     const rx=w*(.06+phase*.57)*(.77+spread*.26);
     const ry=h*(.045+phase*.57);
     const alpha=Math.sin(phase*Math.PI)*(.16+beat*.10);
     ctx.beginPath();
     for(let i=0;i<=144;i++){
       const a=i*TAU/144;
       const wave=1+.045*Math.sin(a*4-time*.9+j*.19);
       const x=cx+rx*Math.cos(a)*wave;
       const y=cy+ry*Math.sin(a)*wave+angle*(x-cx)*.06;
       if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
     }
     ctx.closePath();ctx.strokeStyle=dark?'rgba(173,222,255,'+alpha+')':'rgba(34,91,174,'+alpha+')';
     ctx.lineWidth=j%4===0?2:1;ctx.stroke();
   }
   // The listener is at the acoustic center. A circular array of 127 fins
   // responds to playback and tone, with the same material as the hero sculpture.
   if(!active){
     const radius=Math.min(w*.105,h*.145);
     const height=radius*.26;
     const bars=127;
     ctx.save();
     ctx.translate(cx,cy);
     const well=ctx.createRadialGradient(0,0,0,0,0,radius*1.15);
     well.addColorStop(0,dark?'#192d4d':'#e5f4ff');
     well.addColorStop(.78,dark?'#1b3357':'#bdd8fb');
     well.addColorStop(1,'#ffffff00');
     ctx.fillStyle=well;ctx.beginPath();ctx.ellipse(0,0,radius*1.12,radius*.70,0,0,TAU);ctx.fill();
     const rim=ctx.createLinearGradient(-radius,-height,radius,height);
     rim.addColorStop(0,'#c9eeff');rim.addColorStop(.31,'#457ac8');
     rim.addColorStop(.52,'#effaff');rim.addColorStop(.8,'#315dac');rim.addColorStop(1,'#9fe7ff');
     const fins=[];
     for(let j=0;j<bars;j++){
       const a=j*TAU/bars;
       const motion=.5+.5*Math.sin(a*5-time*1.8)+beat*.55;
       const outer=radius*(1+.055*Math.sin(a*3-time*.65));
       fins.push({a,x:Math.cos(a)*outer,y:Math.sin(a)*outer*.56,len:height*(.58+motion*.85)});
     }
     fins.sort((a,b)=>a.y-b.y);
     for(const fin of fins){
       ctx.lineCap='round';
       ctx.beginPath();ctx.moveTo(fin.x,fin.y+height*.21);ctx.lineTo(fin.x*.91,fin.y-fin.len);
       ctx.strokeStyle=rim;ctx.lineWidth=Math.max(1.3,radius*.036);ctx.stroke();
     }
     ctx.fillStyle=dark?'#c9e5ff':'#294b81';
     ctx.font='500 '+Math.max(10,radius*.105)+'px Arial';
     ctx.textAlign='center';ctx.textBaseline='middle';
     ctx.fillText('Listener',0,3);
     ctx.restore();
   }
   for(const p of nodes){
     const y=p.y+p.r+12;
     ctx.save();ctx.translate(p.x,y);ctx.scale(1,.25);
     const radius=p.r*1.36;
     const shadow=ctx.createRadialGradient(0,0,0,0,0,radius);
     shadow.addColorStop(0,dark?'#0005':'#1b448d40');shadow.addColorStop(1,'#21458d00');
     ctx.fillStyle=shadow;ctx.fillRect(-radius,-radius,radius*2,radius*2);
     if(p===active||playing){
       ctx.beginPath();ctx.arc(0,0,radius*(1+beat*.18),0,TAU);
       ctx.strokeStyle=dark?'#b4e9ffb0':'#396bd6a0';ctx.lineWidth=1.7;ctx.stroke();
     }
     ctx.restore();
   }
   // Ease the wavefronts into the surrounding page background.
   ctx.globalCompositeOperation='destination-in';
   const horizontal=ctx.createLinearGradient(0,0,w,0);
   horizontal.addColorStop(0,'transparent');horizontal.addColorStop(.035,'black');
   horizontal.addColorStop(.965,'black');horizontal.addColorStop(1,'transparent');
   ctx.fillStyle=horizontal;ctx.fillRect(0,0,w,h);
   const vertical=ctx.createLinearGradient(0,0,0,h);
   vertical.addColorStop(0,'transparent');vertical.addColorStop(.04,'black');
   vertical.addColorStop(.96,'black');vertical.addColorStop(1,'transparent');
   ctx.fillStyle=vertical;ctx.fillRect(0,0,w,h);
   ctx.restore();
 }
 return {build,paint};
}

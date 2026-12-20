import { signal } from './signal.js';
import { illustration } from './instruments.js';
import { theatre } from './venue.js';

const $=id=>document.getElementById(id);
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
// Horizontal offset and depth follow the app's five rows. Both stacks use one EQ.
const layout={
 sub_bass:[-.36,0,'Bass L'], cymbals:[0,0,'Cymbals'], bass_stacks_r:[.36,0,'Bass R'],
 piano_keys:[-.205,1,'Keys'], drums:[.205,1,'Drums'],
 bass_guitar:[-.36,2,'Bass guitar'], guitar:[.36,2,'Guitar'],
 male_vocal:[-.135,3,'Male vocals'], female_vocal:[.135,3,'Female vocals'],
 brass:[-.30,4,'Brass'], strings:[.30,4,'Strings']
};
function pagination(){
 const sections=[...document.querySelectorAll('main > section, #contact')];
 const names=['Home','Stage','Equalizer','Inside Ezzeq','AutoEq','Signal','Install','Download'];
 const bar=$('pages');
 let current=0;
 function track(){
   // Keep Stage navigation available when only its upper half is visible.
   const center=innerHeight*(sections[1].getBoundingClientRect().top>0 ? .64 : .46);
   const index=sections.findLastIndex(s=>s.getBoundingClientRect().top<=center);
   current=scrollY+innerHeight>=document.documentElement.scrollHeight-2?sections.length-1:Math.max(0,index);
   bar.hidden=current===0;
   // On short screens the open mixer can push the desk below the fold.
   // Keep the pager off the faders until the bottom of the stage comes into view.
   const dock=current===1 && innerWidth<=1000;
   bar.style.position=dock?'absolute':'';
   bar.style.top=dock?(sections[1].offsetTop+sections[1].offsetHeight-62)+'px':'';
   bar.style.bottom=dock?'auto':'';
   const title=names[current]+'  /  '+(current+1);
   if($('place').textContent!==title)$('place').textContent=title;
   $('next-page').disabled=current===sections.length-1;
 }
 $('back-page').onclick=()=>sections[current-1]?.scrollIntoView();
 $('next-page').onclick=()=>sections[current+1]?.scrollIntoView();
 window.addEventListener('scroll',track,{passive:true});
 window.addEventListener('resize',track);
 new ResizeObserver(track).observe(sections[1]);
 track();
}

export function concert(state,instruments,changed,getBeat){
 pagination();
 const waveform=signal();
 const room=$('venue'),panel=$('mixer'),tether=$('tether'),slider=$('ez-inst-gain'),canvas=$('theatre');
 const light=theatre(canvas);
 const nodes=Object.entries(layout).map(([key,[offset,row,label]],i)=>{
   const inst=instruments.find(item=>item.id===key);
   const el=document.createElement('button');
   el.className='musician';
   el.dataset.instrument=key;
   el.setAttribute('aria-controls','mixer');
   el.setAttribute('aria-expanded','false');
   el.setAttribute('aria-label','Tune '+inst.label);
   el.innerHTML=`<span class="orb">${illustration(key)}</span><span class="caption">${label}</span>`;
   $('players').append(el);
   const p={el,key,id:inst.mirrorOf||key,inst,row,offset,i};
   el.onclick=()=>select(active===p?null:p);
   el.addEventListener('pointerenter',()=>{ hovered=true; });
   el.addEventListener('pointerleave',()=>{ hovered=false; });
   return p;
 });
 let rot=0;
 let active=null,hovered=false,param='gain',w=0,h=0,frame=0,visible=false,paused=false,playing=false;
 let dirty=true,drag=null,yaw=0,pitch=0,angle=0,elevation=0,time=0,last=0,spread=state.soundstage;
 const params=[...panel.querySelectorAll('[data-param]')];
 const defaultPart=()=>({q:1.41,trim:0,enabled:true});
 function resetControls(){
   state.controls=Object.fromEntries(nodes.map(n=>[n.id,defaultPart()]));
 }
 resetControls();
 function custom(){
   document.querySelectorAll('[data-stage-goal]').forEach(b=>b.setAttribute('aria-pressed','false'));
   changed();
 }
 function refreshPanel(){
   if(!active)return;
   const {id,inst}=active,part=state.controls[id];
   const q=param==='q';
   $('ez-inst-name').textContent=id==='sub_bass'?'Bass stacks':inst.label;
   $('ez-inst-range').textContent=part.enabled?inst.range:'Bypassed';
   const bypassLabel=part.enabled?'Bypass instrument EQ':'Enable instrument EQ';
   $('bypass').setAttribute('aria-pressed',part.enabled);
   $('bypass').setAttribute('aria-label',bypassLabel);
   $('bypass').title=bypassLabel;
   params.forEach(b=>b.setAttribute('aria-pressed',b.dataset.param===param));
   slider.min=q ? 0.5 : -6;slider.max=q ? 4 : 6;slider.step=q ? 0.01 : 0.1;
   slider.value=param==='gain'?state.gains[id]:part[param];
   slider.setAttribute('aria-label',q?'Q factor':param==='gain'?'Gain':'Trim');
   const value=+slider.value;
   slider.style.setProperty('--range-pct',100*(value-slider.min)/(slider.max-slider.min)+'%');
   $('ez-inst-val').textContent=q?value.toFixed(2):(value>0?'+':'')+value.toFixed(1)+' dB';
   slider.setAttribute('aria-valuetext',$('ez-inst-val').textContent);
 }
 function select(p){
   active=p;
   panel.hidden=tether.hidden=!p;
   nodes.forEach(n=>n.el.setAttribute('aria-expanded',n===p));
   if(p){
     state.selectedId=p.id;
     param='gain';
     refreshPanel();
   }
   position();
   request();
   if(p)slider.focus({preventScroll:true});
 }
 for(const b of params)b.onclick=()=>{param=b.dataset.param;refreshPanel()};
 slider.oninput=()=>{
   const id=active.id;
   if(param==='gain')state.gains[id]=+slider.value;
   else state.controls[id][param]=+slider.value;
   state.controls[id].enabled=true;
   custom();
 };
 $('bypass').onclick=()=>{
   const part=state.controls[active.id];part.enabled=!part.enabled;custom();
 };
 $('reset-part').onclick=()=>{
   state.controls[active.id]=defaultPart();state.gains[active.id]=0;custom();
 };
 function close(){
   active?.el.focus({preventScroll:true});
   select(null);
 }
 $('dismiss').onclick=close;
 document.addEventListener('keydown',e=>{if(active&&e.key==='Escape')close()});
 document.addEventListener('pointerdown',e=>{
   if(active&&!e.target.closest('#mixer,.musician,.desk,.stage-actions'))select(null);
 });
 // Reserve a clear band next to the chosen row. No controls sit underneath the popover.
 function position(reserve=false){
   if(!w||!h)return;
   const beside=active && !reserve && w>=780;
   const narrow=w<660;
   const pw=active?panel.offsetWidth:0;
   const ph=active?panel.offsetHeight:0;
   const gap=active&&!beside?ph+38:0;
   const size=clamp(Math.min(w*(narrow?.115:.071),(h-gap)*.105),34,66);
   const start=size*.6+28, end=h-gap-size*.6-58;
   const above=active&&active.row>=3;
   const breadth=.70+.38*spread;
   for(const p of nodes){
     const depth=(p.row-2)/2;
     const lateral=p.offset*breadth*(narrow&&p.row===3?1.18:1);
     const x=lateral*Math.cos(angle)+depth*Math.sin(angle)*.045;
     const shift=gap?0:Math.sin(angle)*lateral*h*.08+elevation*depth*h*.035;
     const extra=gap&&(above?p.row>=active.row:p.row>active.row)?gap:0;
     p.r=size*(.91+.045*p.row)*.5;
     const margin=Math.max(p.r+18,p.caption*.5+12);
     p.x=clamp(w*(.5+x),margin,w-margin);
     p.y=start+(end-start)*p.row/4+extra+shift;
     p.z=depth;
   }
   for(const p of nodes){
     p.el.style.width=(2*p.r)+'px';
     p.el.style.height=(2*p.r)+'px';
     p.el.style.zIndex=p===active?'12':String(3+p.row);
     p.el.style.transform='translate3d('+(p.x-p.r)+'px,'+(p.y-p.r)+'px,0)';
   }
   if(active){
     if(beside){
       const inward=active.x<w*.5;
       for(const right of [inward,!inward]){
         const clearance=Math.max(active.r+18,active.caption*.5+8);
         const x=active.x+(right?clearance:-clearance-pw);
         if(x<8||x+pw>w-8)continue;
         for(const fraction of [.5,.35,.65,.2,.8,0,1]){
           const y=clamp(active.y-ph*fraction,6,h-ph-6);
           const blocked=nodes.some(p=>{
             if(p===active)return false;
             const ex=Math.max(p.r+8,p.caption*0.5+4);
             return p.x+ex>x && p.x-ex<x+pw && p.y+p.r+24>y && p.y-p.r-6<y+ph;
           });
           if(blocked)continue;
           panel.style.transform='translate3d('+x+'px,'+y+'px,0)';
           const length=clearance-active.r;
           tether.style.cssText='height:1px;width:'+length+'px;background:var(--track);left:'+(right?x-length:x+pw)+'px;top:'+active.y+'px';
           return;
         }
       }
       return position(true);
     }
     tether.style.cssText='';
     const x=clamp(active.x-pw/2,8,w-pw-8);
     const above=active.row>=3;
     const y=clamp(above?active.y-active.r-12-ph:active.y+active.r+27,6,h-ph-6);
     panel.style.transform='translate3d('+x+'px,'+y+'px,0)';
     tether.style.left=active.x+'px';
     tether.style.top=(above?y+ph:active.y+active.r+15)+'px';
   }
 }
 function paint(now){
   frame=0;
   if(!visible||document.hidden)return;
   if(!paused && !drag && !active && now-last<16){request();return}
   const dt=Math.min(0.05,(now-last)/1000 || 0.016);
   last=now;
   const moving=!paused && !hovered && !active;
   if(!paused)time+=dt;
   if(moving) rot += dt * (playing ? .65 : .22);
   const ease=paused?1:1-Math.exp(-dt*10);
   angle+=(yaw-angle)*ease;
   elevation+=(pitch-elevation)*ease;
   spread+=(state.soundstage-spread)*ease;
   if(dirty || Math.abs(angle-yaw)+Math.abs(elevation-pitch)+Math.abs(spread-state.soundstage)>.0001 || paused) position();
   dirty=false;
   const liveBeat=playing&&!paused&&typeof getBeat==='function'?getBeat():undefined;
   light.paint(nodes,active,time,playing&&!paused,angle,elevation,{spread,reverb:state.reverb,tilt:state.tilt,rot,beat:liveBeat});
   if(!paused)request();
 }
 function request(){if(!frame)frame=requestAnimationFrame(paint)}
 canvas.onpointerdown=e=>{
   drag={x:e.clientX,y:e.clientY,yaw,pitch};
   canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
   if(!drag)return;
   yaw=clamp(drag.yaw+(e.clientX-drag.x)*1.65/w,-.47,.47);
   pitch=clamp(drag.pitch+(e.clientY-drag.y)/h,-.38,.38);
   request();
 };
 canvas.onlostpointercapture=()=>drag=null;
 $('home-view').onclick=()=>{yaw=pitch=0;request()};
 new ResizeObserver(()=>{
   w=room.clientWidth;h=room.clientHeight;
   for(const p of nodes)p.caption=p.el.lastElementChild.offsetWidth;
   light.build(w,h);
   position();
   // Resizing clears the canvas. Paint before waiting for an intersection notification.
   const liveBeat=playing&&!paused&&typeof getBeat==='function'?getBeat():undefined;
   light.paint(nodes,active,time,playing&&!paused,angle,elevation,{spread,reverb:state.reverb,tilt:state.tilt,rot,beat:liveBeat});
   request();
 }).observe(room);
 new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=performance.now();request()}).observe(room);
 document.addEventListener('visibilitychange',request);
 return {
   resetControls,
   enter(key){
     select(nodes.find(n=>n.key===key)||null);
     $('stage').scrollIntoView();
   },
   update(){
     dirty=true;
     refreshPanel();
     const ranges=[['spread',state.soundstage],['reverb',state.reverb],['tilt',state.tilt]];
     for(const [name,value] of ranges){
       const input=$('ez-stage-'+name);
       input.previousElementSibling.textContent=name==='tilt'?(value===0?'Flat':Math.round(Math.abs(value)*100)+(value<0?'% warm':'% bright')):Math.round(value*100)+'%';
     }
     for(const p of nodes){
       const part=state.controls[p.id];
       p.el.classList.toggle('muted-part',!part.enabled);
       p.el.style.setProperty('--boost',clamp((state.gains[p.id]+part.trim)/10,-1,1));
     }
     request();
   },
   playing(value){playing=value;room.classList.toggle('audible',value);request()},
   pause(value){
     document.documentElement.classList.toggle('motion-off',value);
   waveform(value);paused=value;room.classList.toggle('still',value);
     $('pause-show').textContent=paused?'▷':'Ⅱ';
     $('pause-show').setAttribute('aria-label',paused?'Resume animation':'Pause animation');
     request();
   }
 };
}


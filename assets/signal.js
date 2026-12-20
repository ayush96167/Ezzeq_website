export function signal(){
 const canvas=document.getElementById('signal-waves');
 const ctx=canvas.getContext('2d');
 const theme=document.documentElement;
 const steps=[...document.querySelectorAll('.signal-steps button')];
 let focus=.1,dest=.1,frame=0,paused=false,visible=false,time=0,last=0;
 function request(){if(!frame)frame=requestAnimationFrame(draw)}
 function draw(now){
   frame=0;
   if(!visible||document.hidden)return;
   const dt=Math.min(70,now-last);
   last=now;
   if(!paused)time+=dt*.001;
   focus+=(dest-focus)*(paused?1:1-Math.exp(-dt/240));
   const {width:w,height:h}=canvas;
   ctx.clearRect(0,0,w,h);
   for(let j=0;j<29;j++){
     ctx.beginPath();
     const light=theme.dataset.theme==='light';
     ctx.strokeStyle='hsla('+(light?200+j*1.6:178+j*2.5)+',95%,'+(light?43+j*.44:66+j*.6)+'%,.56)';
     for(let i=0;i<=300;i++){
       const x=i/300;
       const strength=.15+.28*Math.exp(-((x-focus)**2)*23);
       const envelope=.56+.44*Math.sin(x*15+time);
       const y=.5+strength*envelope*Math.sin(x*17-time*1.35+j*.103);
       ctx.lineTo(x*w,y*h);
     }
     ctx.stroke();
   }
   if(!paused)request();
 }
 steps.forEach((button,i)=>button.onclick=()=>{
   dest=(i+.5)/steps.length;
   document.getElementById('signal-copy').textContent=button.dataset.copy;
   steps.forEach(b=>b.setAttribute('aria-pressed',b===button));
   request();
 });
 new MutationObserver(request).observe(theme,{attributeFilter:['data-theme']});
 steps[0].click();
 new ResizeObserver(()=>{
   canvas.width=canvas.clientWidth*Math.min(2,devicePixelRatio);
   canvas.height=canvas.clientHeight*Math.min(2,devicePixelRatio);
   request();
 }).observe(canvas);
 new IntersectionObserver(([e])=>{visible=e.isIntersecting;request()}).observe(canvas);
 document.addEventListener('visibilitychange',request);
 return value=>{paused=value;request()};
}

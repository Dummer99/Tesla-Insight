(function(){
'use strict';
const NS='http://www.w3.org/2000/svg';
const $=s=>document.querySelector(s);
const $$=s=>Array.prototype.slice.call(document.querySelectorAll(s));
let uid=0;

let mode='pc', current='overview', lastTab='overview', demo='normal', theme='dark';

const TITLES={
  overview:['总览','示例市 · 高新区 · 示范路 · 更新于 02:52'],
  drives:['行程','65 段 · 587.6 km · 12.17 – 12.30'],
  charging:['充电','5 条记录 · 128.9 kWh · 1 次直流'],
  battery:['电池','满充 458.7 km · 容量估算 62.9 kWh'],
  stats:['统计','近 14 日 · 65 段 · 6 个行政区'],
  vehicle:['车辆','Model 3 RWD · 19,840 km'],
  settings:['设置','数据源 · 电价 · 数据质量']
};
const ORDER=['overview','drives','charging','battery','stats','vehicle','settings'];
const TABS=['overview','drives','charging','battery','stats'];

/* ---------------- 主题 / 调色板 ---------------- */
function palette(){
  const cs=getComputedStyle(document.body);
  const g=n=>cs.getPropertyValue(n).trim();
  return {
    accent:g('--accent'),accent2:g('--accent-2'),blue:g('--blue'),green:g('--green'),
    amber:g('--amber'),dim:g('--text-3'),muted:g('--text-2'),text:g('--text'),
    grid:g('--chart-grid'),axis:g('--chart-axis'),bg:g('--bg-elev')
  };
}
function svgEl(tag,attrs){
  const n=document.createElementNS(NS,tag);
  for(const k in attrs) n.setAttribute(k,attrs[k]);
  return n;
}
function tipFor(box){
  let t=box.querySelector('.tip');
  if(!t){ t=document.createElement('div'); t.className='tip'; box.appendChild(t); }
  return t;
}

/* ---------------- 柱状图 ---------------- */
function drawBars(box){
  const P=palette(), w=box.clientWidth, h=+box.dataset.h||180;
  if(!w) return;
  box.innerHTML='';
  const vals=box.dataset.values.split(',').map(Number);
  const labels=(box.dataset.labels||'').split(',');
  const avg=box.dataset.avg?+box.dataset.avg:null;
  const unit=box.dataset.unit||'';
  const color=P[box.dataset.color||'accent']||P.accent;
  const sparse=box.dataset.sparse==='1';
  const padT=16,padB=22,innerH=h-padT-padB,base=padT+innerH;
  const max=(Math.max.apply(null,vals.concat(avg!==null&&!isNaN(avg)?[avg]:[0]))*1.16)||1;
  const n=vals.length, slot=w/n;
  const bw=sparse?Math.min(slot*.56,10):Math.min(slot*.42,24);
  const svg=svgEl('svg',{viewBox:'0 0 '+w+' '+h,width:'100%',height:h,role:'img'});
  const defs=svgEl('defs'); svg.appendChild(defs);
  const gid='bg'+(++uid);
  const g=svgEl('linearGradient',{id:gid,x1:'0',y1:'0',x2:'0',y2:'1'});
  g.appendChild(svgEl('stop',{offset:'0%','stop-color':color,'stop-opacity':'.96'}));
  g.appendChild(svgEl('stop',{offset:'100%','stop-color':color,'stop-opacity':'.30'}));
  defs.appendChild(g);

  [0,.5,1].forEach(function(f){
    svg.appendChild(svgEl('line',{x1:0,y1:padT+innerH*f,x2:w,y2:padT+innerH*f,stroke:P.grid,'stroke-width':1}));
  });
  const hi=svgEl('rect',{x:0,y:padT,width:slot,height:innerH,rx:8,fill:color,opacity:0});
  svg.appendChild(hi);

  const bars=[];
  vals.forEach(function(v,i){
    const bh=Math.max(2,(v/max)*innerH);
    const x=slot*i+(slot-bw)/2, y=base-bh;
    const r=Math.min(5,bw/2,bh/2);
    let d;
    if(bh<=r+.6){ d='M'+x+' '+y+'h'+bw+'v'+bh+'h'+(-bw)+'z'; }
    else{
      d='M'+x+' '+base+'V'+(y+r)+'a'+r+' '+r+' 0 0 1 '+r+' '+(-r)+'h'+(bw-2*r)+'a'+r+' '+r+' 0 0 1 '+r+' '+r+'V'+base+'Z';
    }
    const p=svgEl('path',{d:d,fill:'url(#'+gid+')',opacity:v===0?.25:1});
    p.style.transformBox='fill-box'; p.style.transformOrigin='center bottom';
    p.style.animation='barGrow .55s cubic-bezier(.22,.61,.36,1) both';
    p.style.animationDelay=(i*16)+'ms';
    svg.appendChild(p); bars.push(p);
  });

  if(avg!==null&&!isNaN(avg)){
    const y=padT+innerH-(avg/max)*innerH;
    svg.appendChild(svgEl('line',{x1:0,y1:y,x2:w,y2:y,stroke:P.dim,'stroke-width':1,'stroke-dasharray':'3 5','stroke-opacity':'.8'}));
  }

  let step=1;
  if(sparse) step=3;
  else if(slot<36) step=3;
  else if(slot<38) step=2;
  const last=n-1;
  labels.forEach(function(lb,i){
    if(!lb) return;
    if(i%step!==0 && i!==last) return;
    if(i!==last && step>1 && i>last-2) return;
    const t=svgEl('text',{x:Math.min(w-2,Math.max(2,slot*i+slot/2)),y:h-5,'text-anchor':'middle','font-size':10,fill:P.axis});
    t.setAttribute('font-family','Manrope, Noto Sans SC, sans-serif');
    t.textContent=lb; svg.appendChild(t);
  });
  box.appendChild(svg);
  if(unit){
    const u=document.createElement('span'); u.className='ax-unit'; u.textContent=unit; box.appendChild(u);
  }

  const tip=tipFor(box);
  box.onpointermove=function(e){
    const r=box.getBoundingClientRect();
    const i=Math.max(0,Math.min(n-1,Math.floor((e.clientX-r.left)/r.width*n)));
    const cx=slot*i+slot/2;
    hi.setAttribute('x',slot*i); hi.setAttribute('opacity','.06');
    tip.innerHTML='<em>'+(labels[i]||('第 '+(i+1)+' 项'))+'</em><b>'+vals[i]+'</b> '+unit;
    tip.style.left=Math.max(46,Math.min(w-46,cx))+'px';
    tip.style.top=Math.max(20,base-(vals[i]/max)*innerH)+'px';
    tip.classList.add('on');
    bars.forEach(function(b,j){ b.setAttribute('opacity', j===i?1:(vals[j]===0?.25:.28)); });
  };
  box.onpointerleave=function(){
    tip.classList.remove('on'); hi.setAttribute('opacity','0');
    bars.forEach(function(b,j){ b.setAttribute('opacity', vals[j]===0?.25:1); });
  };
}

/* ---------------- 折线图 ---------------- */
function smoothPath(pts){
  if(pts.length<3) return pts.map(function(p,i){ return (i?'L':'M')+p[0].toFixed(2)+' '+p[1].toFixed(2); }).join(' ');
  let d='M'+pts[0][0].toFixed(2)+' '+pts[0][1].toFixed(2);
  const t=.17;
  for(let i=0;i<pts.length-1;i++){
    const p0=pts[i-1]||pts[i], p1=pts[i], p2=pts[i+1], p3=pts[i+2]||p2;
    const c1x=p1[0]+(p2[0]-p0[0])*t, c1y=p1[1]+(p2[1]-p0[1])*t;
    const c2x=p2[0]-(p3[0]-p1[0])*t, c2y=p2[1]-(p3[1]-p1[1])*t;
    d+=' C'+c1x.toFixed(2)+' '+c1y.toFixed(2)+' '+c2x.toFixed(2)+' '+c2y.toFixed(2)+' '+p2[0].toFixed(2)+' '+p2[1].toFixed(2);
  }
  return d;
}
function drawCurve(box){
  const P=palette(), w=box.clientWidth, h=+box.dataset.h||150;
  if(!w) return;
  box.innerHTML='';
  let series=[];
  try{ series=JSON.parse(box.dataset.series||'[]'); }catch(err){ series=[]; }
  if(!series.length||!series[0]||!series[0].v||!series[0].v.length){
    box.onpointermove=null; box.onpointerleave=null;
    box.innerHTML='<div class="chart-empty" style="height:'+h+'px"><b>暂无曲线数据</b><span>完成一次同步后即可查看趋势。</span></div>';
    return;
  }
  const xs=(box.dataset.xlabels||'').split(',').filter(Boolean);
  const unit=box.dataset.unit||'';
  const n=series[0].v.length;
  const padT=12,padB=xs.length?20:8,padL=9,padR=9,innerH=h-padT-padB,innerW=w-padL-padR,base=padT+innerH;
  const all=[]; series.forEach(function(s){ s.v.forEach(function(v){ all.push(v); }); });
  const dmax=Math.max.apply(null,all), dmin=Math.min.apply(null,all);
  let yMax,yMin=0;
  if(dmax>0&&(dmax-dmin)/dmax<.25){
    const span=(dmax-dmin)||1;
    yMax=dmax+span*.9; yMin=Math.max(0,dmin-span*.9);
  }else{ yMax=dmax*1.12||1; }
  const X=function(i){ return n===1?padL+innerW/2:padL+(i/(n-1))*innerW; };
  const Y=function(v){ return padT+innerH-((v-yMin)/(yMax-yMin))*innerH; };
  const svg=svgEl('svg',{viewBox:'0 0 '+w+' '+h,width:'100%',height:h,role:'img'});
  const defs=svgEl('defs'); svg.appendChild(defs);

  [0,1/3,2/3,1].forEach(function(f){
    svg.appendChild(svgEl('line',{x1:padL,y1:padT+innerH*f,x2:w-padR,y2:padT+innerH*f,stroke:P.grid,'stroke-width':1}));
  });

  series.forEach(function(s){
    const color=P[s.color]||s.color;
    const pts=s.v.map(function(v,i){ return [X(i),Y(v)]; });
    const d=smoothPath(pts);
    if(s.area&&n>=4){
      const gid='cg'+(++uid);
      const g=svgEl('linearGradient',{id:gid,x1:'0',y1:'0',x2:'0',y2:'1'});
      g.appendChild(svgEl('stop',{offset:'0%','stop-color':color,'stop-opacity':'.26'}));
      g.appendChild(svgEl('stop',{offset:'100%','stop-color':color,'stop-opacity':'0'}));
      defs.appendChild(g);
      svg.appendChild(svgEl('path',{d:d+' L '+X(n-1).toFixed(2)+' '+base+' L '+X(0).toFixed(2)+' '+base+' Z',fill:'url(#'+gid+')'}));
    }
    const line=svgEl('path',{d:d,fill:'none',stroke:color,'stroke-width':2.2,'stroke-linejoin':'round','stroke-linecap':'round'});
    line.style.strokeDasharray='1400'; line.style.strokeDashoffset='1400';
    line.style.animation='lineIn 1s cubic-bezier(.22,.61,.36,1) both';
    svg.appendChild(line);
    if(n<=6){
      s.v.forEach(function(v,i){
        svg.appendChild(svgEl('circle',{cx:X(i),cy:Y(v),r:2.7,fill:color,stroke:P.bg,'stroke-width':1.8}));
      });
    }
    svg.appendChild(svgEl('circle',{cx:X(n-1),cy:Y(s.v[n-1]),r:3.2,fill:color,stroke:P.bg,'stroke-width':2}));
  });

  xs.forEach(function(lb,i){
    const x=xs.length===1?w/2:padL+(i/(xs.length-1))*innerW;
    const t=svgEl('text',{x:Math.min(w-2,Math.max(2,x)),y:h-4,fill:P.axis,'font-size':10,
      'text-anchor':i===0?'start':(i===xs.length-1?'end':'middle')});
    t.setAttribute('font-family','Manrope, Noto Sans SC, sans-serif');
    t.textContent=lb; svg.appendChild(t);
  });

  const guide=svgEl('line',{x1:padL,y1:padT,x2:padL,y2:base,stroke:P.dim,'stroke-width':1,'stroke-dasharray':'3 3',opacity:0});
  svg.appendChild(guide);
  const c0=P[series[0].color]||series[0].color;
  const dot=svgEl('circle',{r:3.6,fill:c0,stroke:P.bg,'stroke-width':2,opacity:0});
  svg.appendChild(dot);
  box.appendChild(svg);

  const tip=tipFor(box);
  box.onpointermove=function(e){
    const r=box.getBoundingClientRect();
    const frac=(e.clientX-r.left)/r.width;
    const xp=Math.max(0,Math.min(1,((frac*w)-padL)/innerW));
    const i=Math.round(xp*(n-1));
    const cx=X(i), v=series[0].v[i];
    guide.setAttribute('x1',cx); guide.setAttribute('x2',cx); guide.setAttribute('opacity','.45');
    dot.setAttribute('cx',cx); dot.setAttribute('cy',Y(v)); dot.setAttribute('opacity','1');
    let extra='';
    for(let k=1;k<series.length;k++){ extra+=' · '+(series[k].label||'')+' '+series[k].v[i]; }
    tip.innerHTML=(xs[i]?'<em>'+xs[i]+'</em>':'')+'<b>'+v+'</b> '+(unit||'')+extra;
    tip.style.left=Math.max(40,Math.min(w-40,cx))+'px';
    tip.style.top=Math.max(18,Y(v))+'px';
    tip.classList.add('on');
  };
  box.onpointerleave=function(){
    tip.classList.remove('on');
    guide.setAttribute('opacity','0'); dot.setAttribute('opacity','0');
  };
}

function renderCharts(){
  $$('[data-chart]').forEach(function(box){
    if(!box.offsetWidth) return;
    if(box.dataset.empty==='1') return;
    if(box.dataset.chart==='bars') drawBars(box); else drawCurve(box);
  });
}

/* ---------------- 行程数据 ---------------- */
const TRIPS={
  t1:{start:'示范路',end:'示例东街',date:'12 月 30 日',time:'00:28 – 00:42',dur:14,dist:4.3,eff:165,max:77,kwh:0.71,
      climb:'22 / 18 m',soc:'93 → 90 %',tag:'短途',
      path:'M60 172 C 110 170, 132 118, 190 112 S 272 146, 322 116 S 402 58, 470 64 S 530 90, 548 64',
      sDot:[60,172],eDot:[548,64],sTxt:[74,192,'起 · 示范路'],eTxt:[548,34,'终 · 示例东街'],
      points:148,speed:[0,18,34,22,41,58,64,52,77,60,38,29,44,51,0],
      note:'海拔 412 → 434 m；空调关闭；起终点均在示范路周边。'},
  t2:{start:'示范路',end:'示范路',date:'12 月 29 日',time:'23:38 – 23:59',dur:21,dist:8.4,eff:170,max:105,kwh:1.43,
      climb:'34 / 33 m',soc:'96 → 93 %',tag:'环线',
      path:'M96 176 C 58 120, 150 50, 300 56 S 542 96, 508 148 S 358 188, 250 168 S 118 138, 96 176',
      sDot:[96,176],eDot:[106,168],sTxt:[110,196,'起 · 示范路'],eTxt:[120,150,'终 · 示范路'],
      points:262,speed:[0,22,41,55,48,63,71,85,97,105,88,70,52,34,0],
      note:'环线返程；夜间道路通畅，均速高于日常通勤。'},
  t3:{start:'示范路',end:'示范路',date:'12 月 29 日',time:'11:40 – 11:42',dur:2,dist:0.2,eff:150,max:23,kwh:0.03,
      climb:'3 / 2 m',soc:'94 → 94 %',tag:'挪车',
      path:'M240 120 C 258 104, 300 96, 330 108 S 360 132, 340 140 S 286 142, 266 136 S 238 132, 240 120',
      sDot:[240,120],eDot:[340,140],sTxt:[252,104,'起'],eTxt:[352,152,'终'],
      points:14,speed:[0,9,18,23,15,8,0],
      note:'停车场内短距离挪车，GPS 漂移对里程影响较大。'},
  t4:{start:'示范北路',end:'示范路',date:'12 月 29 日',time:'11:03 – 11:25',dur:22,dist:9.5,eff:122,max:84,kwh:1.16,
      climb:'41 / 40 m',soc:'96 → 94 %',tag:'通勤',
      path:'M70 60 C 140 62, 180 110, 250 118 S 340 96, 402 118 S 500 168, 552 156',
      sDot:[70,60],eDot:[552,156],sTxt:[84,48,'起 · 示范北路'],eTxt:[552,180,'终 · 示范路'],
      points:286,speed:[0,16,28,37,46,52,61,72,84,76,58,44,30,0],
      note:'午间通勤，全程 22 分钟，能耗 122 Wh/km 为近期最低。'},
  t5:{start:'示例东街',end:'示范北路',date:'12 月 29 日',time:'09:49 – 10:18',dur:29,dist:11.4,eff:148,max:82,kwh:1.69,
      climb:'46 / 52 m',soc:'98 → 96 %',tag:'通勤',
      path:'M70 168 C 150 166, 190 120, 260 124 S 350 156, 412 118 S 500 52, 556 68',
      sDot:[70,168],eDot:[556,68],sTxt:[84,192,'起 · 示例东街'],eTxt:[556,48,'终 · 示范北路'],
      points:338,speed:[0,14,26,35,48,58,66,74,82,71,55,40,28,0],
      note:'早高峰后段，含 2 处红灯等待 3 分钟。'},
  t6:{start:'示范路',end:'示例东街',date:'12 月 29 日',time:'00:17 – 00:31',dur:14,dist:4.4,eff:182,max:72,kwh:0.80,
      climb:'20 / 17 m',soc:'100 → 98 %',tag:'短途',
      path:'M60 176 C 118 172, 140 128, 200 122 S 280 150, 340 128 S 420 92, 470 104',
      sDot:[60,176],eDot:[470,104],sTxt:[74,196,'起 · 示范路'],eTxt:[470,84,'终 · 示例东街'],
      points:152,speed:[0,15,28,40,52,64,72,58,44,30,0],
      note:'低温冷启动，能耗 182 Wh/km 偏高。'},
  t7:{start:'示范路',end:'示范路',date:'12 月 28 日',time:'23:40 – 00:01',dur:21,dist:8.3,eff:202,max:100,kwh:1.68,
      climb:'36 / 35 m',soc:'100 → 97 %',tag:'环线',
      path:'M100 60 C 180 40, 300 62, 380 100 S 500 150, 470 172 S 300 180, 200 160 S 90 120, 100 60',
      sDot:[100,60],eDot:[108,50],sTxt:[114,44,'起 · 示范路'],eTxt:[124,32,'终 · 示范路'],
      points:258,speed:[0,24,46,62,78,92,100,84,66,50,34,0],
      note:'夜间环线，均速最高的一段，能耗 202 Wh/km。'},
  t8:{start:'示范路',end:'示范路',date:'12 月 28 日',time:'12:00 – 12:02',dur:2,dist:0.3,eff:233,max:14,kwh:0.07,
      climb:'1 / 1 m',soc:'99 → 99 %',tag:'挪车',
      path:'M300 100 C 312 92, 336 92, 348 100 S 356 116, 340 118 S 306 116, 300 100',
      sDot:[300,100],eDot:[340,118],sTxt:[312,86,'起'],eTxt:[352,132,'终'],
      points:18,speed:[0,8,14,6,0],
      note:'车位内挪动 0.3 km，GPS 精度受限。'}
};

function pickTrip(id){
  const d=TRIPS[id]; if(!d) return;
  $('#dRoute').innerHTML=d.start+' <svg class="ic"><use href="#i-arrow-r"/></svg> '+d.end;
  $('#dSub').textContent=d.date+' '+d.time+' · '+d.dur+' 分钟';
  const tag=$('#dTag');
  tag.className='tag '+(d.tag==='短途'?'info':'plain');
  tag.innerHTML='<i></i>'+d.tag;
  $('#dDist').innerHTML=d.dist+'<span>km</span>';
  $('#dDur').innerHTML=d.dur+'<span>min</span>';
  $('#dEff').innerHTML=d.eff+'<span>Wh/km</span>';
  $('#dMax').innerHTML=d.max+'<span>km/h</span>';
  $('#dAvg').innerHTML=(d.dist/(d.dur/60)).toFixed(1)+'<span>km/h</span>';
  $('#dKwh').innerHTML=d.kwh+'<span>kWh</span>';
  $('#dClimb').innerHTML=d.climb.replace(' / ','<span> / ')+'</span>';
  $('#dSoc').innerHTML=d.soc.replace(' → ','<span>→ ')+'</span>';
  $('#dPath').setAttribute('d',d.path);
  $('#dPathGlow').setAttribute('d',d.path);
  $('#dStartDot').setAttribute('cx',d.sDot[0]); $('#dStartDot').setAttribute('cy',d.sDot[1]);
  $('#dEndDot').setAttribute('cx',d.eDot[0]); $('#dEndDot').setAttribute('cy',d.eDot[1]);
  const st=$('#dStartTxt'), et=$('#dEndTxt');
  st.setAttribute('x',d.sTxt[0]); st.setAttribute('y',d.sTxt[1]); st.textContent=d.sTxt[2];
  et.setAttribute('x',d.eTxt[0]); et.setAttribute('y',d.eTxt[1]); et.textContent=d.eTxt[2];
  $('#dPointCount').textContent=d.points+' 个定位点';
  $('#dLegendNote').textContent='峰值 '+d.max+' km/h · 均速 '+(d.dist/(d.dur/60)).toFixed(1)+' km/h';
  $('#dNote').textContent=d.note;

  const box=$('#dSpeedChart');
  const xl=[0,.25,.5,.75,1].map(function(f){
    const m=Math.round(d.dur*f);
    return f===0?'0′':(f===1?d.dur+'′':m+'′');
  });
  box.dataset.series=JSON.stringify([{v:d.speed,color:'blue',area:true}]);
  box.dataset.xlabels=xl.join(',');
  delete box.dataset.empty;
  if(box.offsetWidth){ box.innerHTML=''; drawCurve(box); }
  $$('.trip[data-trip]').forEach(function(el){
    const on=el.dataset.trip===id;
    el.classList.toggle('on',on);
    el.setAttribute('aria-pressed',on?'true':'false');
  });
}

/* ---------------- 充电记录 ---------------- */
const CHARGES={
  c2:{when:'12/20 10:41 · 直流快充',kwh:'52.74',tag:'峰值 177 kW',soc:'SOC 15% → 100%',unit:'kW',place:'会展大道 · 滨河新区',period:'12/20 10:41 – 11:38 · 57 分钟',type:'直流快充 · 峰值 177 kW',
      series:[{v:[0,96,124,129,177,158,142,139,136,124,113,101,91,74,60,49,40,30,7],color:'green',area:true}],
      xs:'15%,20%,28%,42%,55%,68%,82%,91%,99%',avg:'55.5 kW',range:'389.9 km',loss:'5.9%'},
  c1:{when:'12/30 01:47 · 交流家充',kwh:'6.36',tag:'平均 6.2 kW',soc:'SOC 90% → 100%',place:'示例东街 · 家充',period:'12/30 01:47 – 02:49 · 62 分钟',type:'交流家充 · 6.2 kW',
      series:[{v:[4.8,6.1,6.2,6.2,6.2,6.2,6.1,5.6,4.0,2.2,0.9,0],color:'green',area:true}],
      xs:'90%,93%,96%,98%,100%',avg:'6.2 kW',range:'45.9 km',loss:'3.4%'},
  c3:{when:'12/28 00:30 · 交流家充',kwh:'38.92',tag:'平均 6.8 kW',soc:'SOC 38% → 100%',place:'示例东街 · 家充',period:'12/28 00:30 – 06:12 · 342 分钟',type:'交流家充 · 7.0 kW',
      series:[{v:[0,5.2,6.6,6.9,7.0,7.0,7.0,7.0,7.0,6.8,6.2,4.5,2.0,0],color:'green',area:true}],
      xs:'38%,55%,70%,85%,95%,100%',avg:'6.8 kW',range:'284.4 km',loss:'4.6%'},
  c4:{when:'12/24 00:47 · 交流家充',kwh:'30.88',tag:'平均 6.9 kW',soc:'SOC 45% → 94%',place:'示例东街 · 家充',period:'12/24 00:47 – 05:15 · 268 分钟',type:'交流家充 · 7.0 kW',
      series:[{v:[0,4.8,6.4,6.9,7.0,7.0,7.0,7.0,6.9,6.0,4.2,1.8,0],color:'green',area:true}],
      xs:'45%,60%,72%,84%,92%,94%',avg:'6.9 kW',range:'224.8 km',loss:'4.1%'},
  c5:{when:'12/30 00:45 · 记录未闭环',kwh:'—',tag:'待补全',soc:'缺少结束时间',pending:true,place:'—',period:'12/30 00:45 起 · 未闭环',type:'缺少 end_date',
      avg:'—',range:'—',loss:'—'}
};
function pickCharge(id){
  const d=CHARGES[id]; if(!d) return;
  $('#cgWhen').textContent=d.when;
  $('#cgKwh').textContent=d.kwh;
  const tag=$('#cgTag'); tag.textContent=d.tag; tag.className='tag'+(d.pending?' warn':'');
  const tm=$('#cgTagM');
  if(tm){
    tm.textContent=d.pending?'待补全':(d.when.indexOf('直流')>-1?'直流快充':'交流家充');
    tm.className='tag'+(d.pending?' warn':(d.when.indexOf('直流')>-1?' info':''));
  }
  $('#cgSocNote').textContent=d.soc;
  $('#cgAvg').textContent=d.avg;
  $('#cgRange').textContent=d.range;
  $('#cgLoss').textContent=d.loss;
  if($('#cgPlace')) $('#cgPlace').textContent=d.place;
  if($('#cgPeriod')) $('#cgPeriod').textContent=d.period;
  if($('#cgType')) $('#cgType').textContent=d.type;
  const box=$('#cgChart');
  const cardEl=$('#cgCard');
  if(cardEl) cardEl.classList.toggle('is-empty',!!d.pending);
  if(d.pending){
    box.dataset.empty='1'; box.dataset.series=''; box.onpointermove=null; box.onpointerleave=null;
    box.innerHTML='<div class="chart-empty" style="height:190px"><b>该记录缺少 end_date</b><span>无法计算电量差与功率曲线，可在设置 → 数据质量中重算。</span></div>';
  }else{
    delete box.dataset.empty;
    box.dataset.series=JSON.stringify(d.series);
    box.dataset.xlabels=d.xs;
    box.innerHTML='';
    if(box.offsetWidth) drawCurve(box);
  }
  $$('.chg-row[data-chg]').forEach(function(el){
    const on=el.dataset.chg===id;
    el.classList.toggle('on',on);
    el.setAttribute('aria-pressed',on?'true':'false');
  });
}

/* ---------------- 移动端详情层 ---------------- */
function openDetail(kind){
  if(mode!=='app') return;
  const el=kind==='trip'?$('#tripDetail'):$('#cgCard');
  if(!el) return;
  el.classList.add('open');
  el.scrollTop=0;
  requestAnimationFrame(function(){ renderCharts(); });
  setTimeout(renderCharts,100);
}
function closeDetail(kind){
  const el=kind==='trip'?$('#tripDetail'):$('#cgCard');
  if(el) el.classList.remove('open');
}
function closeDetails(){
  ['tripDetail','cgCard'].forEach(function(id){ const el=document.getElementById(id); if(el) el.classList.remove('open'); });
}

/* ---------------- Toast / 弹层 ---------------- */
let toastTimer=null;
function toast(msg){
  const t=$('#toast');
  t.innerHTML='<svg class="ic"><use href="#i-check"/></svg><span>'+msg+'</span>';
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){ t.classList.remove('on'); },2600);
}
let sheetCb=null;
function openSheet(o){
  $('#sheetTitle').textContent=o.title;
  $('#sheetDesc').textContent=o.desc||'';
  const f=$('#sheetFields'); f.innerHTML='';
  if(o.fields){
    o.fields.forEach(function(fl){
      const d=document.createElement('div'); d.className='field';
      d.innerHTML='<label for="'+fl.id+'">'+fl.label+'</label><input id="'+fl.id+'" value="'+fl.value+'" inputmode="decimal" aria-label="'+fl.label+'">';
      f.appendChild(d);
    });
  }
  const ok=$('[data-sheet="ok"]');
  ok.textContent=o.ok||'确认';
  ok.className='btn '+(o.danger?'danger':'primary');
  sheetCb=o.onOk||null;
  const wrap=$('#sheetWrap');
  wrap.classList.add('on'); wrap.setAttribute('aria-hidden','false');
  setTimeout(function(){ ok.focus(); },80);
}
function closeSheet(){
  const wrap=$('#sheetWrap');
  wrap.classList.remove('on'); wrap.setAttribute('aria-hidden','true');
  sheetCb=null;
}

/* ---------------- 动作表 ---------------- */
function setSync(busy,long,short){
  const b=$('#syncBtn');
  b.classList.toggle('busy',busy);
  $('#syncText').textContent=long||(busy?'同步中…':'已同步 · 2 分钟前');
  $('#syncShort').textContent=short||(busy?'…':'02:52');
}
const ACTIONS={
  refresh:{title:'刷新车辆状态',desc:'读取 TeslaMate 中最新一条 positions 采样（当前 02:52）。',ok:'刷新',
    run:function(){ setSync(true,'同步中…','…'); setTimeout(function(){ setSync(false,'已同步 · 刚刚','02:52'); toast('已刷新 · 新增 1 条采样'); },1000); }},
  climate:{title:'开启空调',desc:'TeslaMate 为只读数据源，无法下发车辆指令。开启空调需先在设置中授权 Tesla Fleet API。',ok:'去授权',
    run:function(){ go('settings'); }},
  fleet:{title:'需要 Fleet API 授权',desc:'该按钮在未授权时置灰。授权后可远程开启空调、闪灯、鸣笛，并读取实时位置。',ok:'去授权',
    run:function(){ go('settings'); }},
  fleetAuth:{title:'开始 Fleet API 授权',desc:'将跳转 Tesla 账号登录，授权范围 vehicle_cmds、vehicle_location。原型不发起真实跳转。',ok:'继续',
    run:function(){ toast('已打开 Tesla 授权页（原型）'); }},
  sync:{title:'立即同步',desc:'从 TeslaMate 读取最近 14 天的数据，预计新增 0–2 条采样。',ok:'同步',
    run:function(){ setSync(true,'同步中…','…'); setTimeout(function(){ setSync(false,'已同步 · 刚刚','02:52'); toast('同步完成 · 240,518 条采样'); },1200); }},
  test:{title:'测试数据库连接',desc:'PostgreSQL · teslamate · 22 张表 · v1.14.0',ok:'测试',
    run:function(){ toast('连接正常 · 延迟 12 ms'); }},
  recalc:{title:'重算该充电过程',desc:'将依据相邻采样补全 end_date 与电量差，影响 1 条记录（12/30 00:45 起）。',ok:'重算',
    run:function(){ toast('已排队重算 · 1 条记录'); }},
  geofence:{title:'添加常用地点',desc:'将“示范路”“示例东街”保存为地理围栏，用于自动命名行程起终点。',ok:'添加',
    run:function(){ toast('已添加 2 个常用地点'); }},
  tou:{title:'配置分时电价',desc:'填写三档电价（元/kWh），保存后充电记录将按峰平谷拆分费用。',ok:'保存',
    fields:[{id:'fGu',label:'谷时 00:00 – 08:00',value:'0.32'},{id:'fPing',label:'平时 08:00 – 18:00',value:'0.58'},{id:'fFeng',label:'峰时 18:00 – 24:00',value:'0.92'}],
    run:function(v){
      $('#setTou').textContent='谷 '+v.fGu+' / 平 '+v.fPing+' / 峰 '+v.fFeng;
      $('#setTou').classList.remove('dim');
      const rows=$$('#s-charging .card.c5 .rows .row b');
      if(rows.length===3){
        rows[0].textContent='¥ '+v.fGu; rows[1].textContent='¥ '+v.fPing; rows[2].textContent='¥ '+v.fFeng;
        rows.forEach(function(r){ r.classList.remove('dim'); });
      }
      toast('已保存 3 档电价');
    }},
  export:{title:'导出 CSV',desc:'导出近 14 天 65 段行程，含距离、时长、能耗、起终点等 12 个字段。',ok:'导出',
    run:function(){ toast('已导出 65 行 · trips.csv'); }},
  report:{title:'生成分享长图',desc:'将 587.6 km、65 段行程、5 次充电汇总为 1080 × 1920 长图。',ok:'生成',
    run:function(){ toast('长图已生成 · 1080 × 1920'); }},
  clear:{title:'清空本地缓存',desc:'仅清除本地缓存的图表与筛选状态，不会影响 TeslaMate 数据库。',ok:'清空',danger:true,
    run:function(){ toast('本地缓存已清空'); }}
};

document.addEventListener('click',function(e){
  const act=e.target.closest('[data-action]');
  if(act){
    const key=act.dataset.action, conf=ACTIONS[key];
    if(!conf) return;
    if(act.getAttribute('aria-disabled')==='true'){ openSheet(ACTIONS.fleet); return; }
    openSheet({title:conf.title,desc:conf.desc,ok:conf.ok,danger:conf.danger,fields:conf.fields,
      onOk:function(v){ conf.run(v); }});
    return;
  }
  const nav=e.target.closest('[data-screen]');
  if(nav){ go(nav.dataset.screen); return; }
  const gotoEl=e.target.closest('[data-goto]');
  if(gotoEl){
    const p=gotoEl.dataset.goto.split('/');
    go(p[0],p[1]);
    if(mode==='app'&&p[0]==='drives'&&p[1]) setTimeout(function(){ openDetail('trip'); },80);
    return;
  }
});

/* ---------------- 路由 ---------------- */
function syncHints(){
  const h=$('#dSpeedHint');
  if(h) h.textContent=mode==='app'?'滑动查看车速':'悬停查看车速';
}
function go(name,id,silent){
  if(!TITLES[name]) return;
  closeDetails();
  current=name;
  if(TABS.indexOf(name)>-1) lastTab=name;
  $$('.screen').forEach(function(s){ s.classList.toggle('on',s.id==='s-'+name); });
  $$('.nav-item[data-screen]').forEach(function(b){
    const on=b.dataset.screen===name;
    b.classList.toggle('on',on);
    if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  $$('.tab[data-screen]').forEach(function(b){
    const on=b.dataset.screen===name;
    b.classList.toggle('on',on);
    b.setAttribute('aria-selected',on?'true':'false');
  });
  $('#pageTitle').textContent=TITLES[name][0];
  $('#pageSub').textContent=TITLES[name][1];
  $('#content').classList.toggle('show-back',mode==='app'&&(name==='vehicle'||name==='settings'));
  $('#scroller').scrollTop=0;
  syncHints();
  if(id&&name==='drives') pickTrip(id);
  if(id&&name==='charging') pickCharge(id);
  const hash='#'+name+(id?'/'+id:'');
  if(!silent&&history.replaceState) history.replaceState(null,'',hash);
  requestAnimationFrame(renderCharts);
  setTimeout(renderCharts,120);
}
window.addEventListener('hashchange',function(){
  const h=location.hash.replace('#','').split('/');
  if(h[0]&&h[0]!==current) go(h[0],h[1],true);
});

/* ---------------- 设备模式 ---------------- */
function layoutPhone(){
  const shell=$('#phoneShell');
  if(!shell) return;
  if(mode!=='app'||window.innerWidth<=820){ shell.style.transform=''; shell.style.height=''; return; }
  let s=Math.min(1,(window.innerHeight-116)/844);
  s=Math.max(.6,s);
  shell.style.transform='scale('+s+')';
  shell.style.height=(844*s)+'px';
}
function setMode(m){
  mode=m==='app'?'app':'pc';
  document.body.classList.toggle('mode-app',mode==='app');
  document.body.classList.toggle('mode-pc',mode==='pc');
  $$('[data-mode]').forEach(function(b){ b.classList.toggle('on',b.dataset.mode===mode); });
  $$('[data-view]').forEach(function(b){ b.classList.toggle('on',b.dataset.view===mode); });
  if(mode==='pc') closeDetails();
  if($('#content')) $('#content').classList.toggle('show-back',mode==='app'&&(current==='vehicle'||current==='settings'));
  syncHints();
  layoutPhone();
  setTimeout(renderCharts,80);
  setTimeout(renderCharts,280);
}
$$('[data-mode]').forEach(function(b){ b.addEventListener('click',function(){ setMode(b.dataset.mode); }); });
$$('[data-view]').forEach(function(b){ b.addEventListener('click',function(){ setMode(b.dataset.view); }); });

/* ---------------- 主题 ---------------- */
function setTheme(t){
  theme=t==='light'?'light':'dark';
  document.body.classList.toggle('theme-light',theme==='light');
  $$('[data-theme]').forEach(function(b){ b.classList.toggle('on',b.dataset.theme===theme); });
  requestAnimationFrame(function(){ setTimeout(renderCharts,50); });
}
$$('[data-theme]').forEach(function(b){ b.addEventListener('click',function(){ setTheme(b.dataset.theme); }); });

/* ---------------- 同步 ---------------- */
$('#syncBtn').addEventListener('click',function(){
  openSheet({title:'立即同步',desc:'从 TeslaMate 读取最近 14 天数据，预计新增 0–2 条采样。',ok:'同步',
    onOk:function(){ ACTIONS.sync.run(); }});
});

/* ---------------- 状态演示 ---------------- */
const EMPTY={
  overview:{t:'近 14 天还没有行程',d:'连接 TeslaMate 并完成首次同步后，这里会显示电量、里程与最近行程。',b:'去设置数据源',act:'goto-settings'},
  drives:{t:'该筛选条件下暂无行程',d:'当前筛选没有匹配的行程，试试切回“全部”。',b:'清除筛选',act:'clear-filter'},
  charging:{t:'还没有充电记录',d:'TeslaMate 会在检测到充电开始时自动记录，也可以手动重算历史数据。',b:'去重算数据',act:'goto-settings'},
  battery:{t:'样本不足，无法评估 SOH',d:'至少需要 1 次完整充电记录。当前筛选下没有可用样本。',b:'查看全部充电',act:'goto-charging'},
  stats:{t:'暂无可统计的数据',d:'行程与充电数据累积后，这里会自动生成趋势与分布。',b:'回到总览',act:'goto-overview'},
  vehicle:{t:'车辆信息未同步',d:'请确认 TeslaMate 的 cars 表已有车辆记录。',b:'重新同步',act:'retry'},
  settings:{t:'设置项加载失败',d:'本地配置读取异常，可重试或清空缓存。',b:'重试',act:'retry'}
};
function skeletonHTML(){
  let s='<div class="sk-grid" style="max-width:1320px;margin:0 auto">';
  s+='<div class="sk" style="grid-column:span 12;height:46px;border-radius:16px"></div>';
  s+='<div class="sk sk-h" style="grid-column:span 8"></div>';
  s+='<div class="sk sk-h" style="grid-column:span 4"></div>';
  for(let i=0;i<4;i++) s+='<div class="sk sk-s" style="grid-column:span 3"></div>';
  s+='<div class="sk sk-m" style="grid-column:span 8"></div>';
  s+='<div class="sk sk-m" style="grid-column:span 4"></div>';
  s+='<div class="sk sk-m" style="grid-column:span 7"></div>';
  s+='<div class="sk sk-m" style="grid-column:span 5"></div>';
  s+='</div>';
  return s;
}
function renderState(){
  const v=$('#stateView');
  $$('#segDemo button').forEach(function(b){ b.classList.toggle('on',b.dataset.demo===demo); });
  if(demo==='normal'){ v.classList.remove('on'); v.innerHTML=''; return; }
  v.classList.add('on');
  if(demo==='skeleton'){ v.innerHTML=skeletonHTML(); return; }
  if(demo==='empty'){
    const e=EMPTY[current]||EMPTY.overview;
    v.innerHTML='<div class="state-card">'+
      '<div class="ico"><svg class="ic"><use href="#i-layers"/></svg></div>'+
      '<b>'+e.t+'</b><p>'+e.d+'</p>'+
      '<button class="btn" data-state-act="'+e.act+'">'+e.b+'</button></div>';
    return;
  }
  v.innerHTML='<div class="state-card err">'+
    '<div class="ico"><svg class="ic"><use href="#i-alert"/></svg></div>'+
    '<b>数据读取失败</b><p>PostgreSQL 连接超时（teslamate · localhost:5432），请检查 TeslaMate 容器状态。</p>'+
    '<button class="btn" data-state-act="retry">重试</button></div>';
}
$('#stateView').addEventListener('click',function(e){
  const b=e.target.closest('[data-state-act]'); if(!b) return;
  const act=b.dataset.stateAct;
  if(act==='retry'){ setDemo('normal'); toast('已重新加载'); return; }
  if(act==='clear-filter'){ setDemo('normal'); applyFilter('all'); return; }
  if(act==='goto-settings'){ setDemo('normal'); go('settings'); return; }
  if(act==='goto-charging'){ setDemo('normal'); go('charging'); return; }
  if(act==='goto-overview'){ setDemo('normal'); go('overview'); return; }
});
function setDemo(m){
  demo=m;
  renderState();
  if(m==='normal') requestAnimationFrame(renderCharts);
}
$$('#segDemo button').forEach(function(b){
  b.addEventListener('click',function(){
    setDemo(b.dataset.demo);
    if(window.innerWidth<=960) closeDemo();
  });
});

/* ---------------- 行程筛选 ---------------- */
function applyFilter(f){
  closeDetail('trip');
  $$('#drvChips .chip').forEach(function(c){ c.classList.toggle('on',c.dataset.filter===f); });
  const card=$('#tripListCard');
  const nodes=Array.prototype.slice.call(card.children);
  let shown=0,hd=null,hdHas=false;
  nodes.forEach(function(n){
    if(n.classList.contains('day-hd')){
      if(hd) hd.style.display=hdHas?'':'none';
      hd=n; hdHas=false;
    }else if(n.classList.contains('trip')){
      const match=f==='all'||(n.dataset.tags||'').split(' ').indexOf(f)>-1;
      n.style.display=match?'':'none';
      if(match){ shown++; hdHas=true; }
    }
  });
  if(hd) hd.style.display=hdHas?'':'none';
  const note=card.querySelector('.mini-note');
  if(note) note.textContent=f==='all'?'仅列出最近 8 段，全库共 65 段 · 587.6 km。'
    :'筛选结果 '+shown+' 段（列表为最近 8 段样本，全库 65 段）。';
  if(shown===0) setDemo('empty'); else if(demo==='empty') setDemo('normal');
}
$$('#drvChips .chip').forEach(function(c){
  c.addEventListener('click',function(){ applyFilter(c.dataset.filter); });
});

/* ---------------- 充电实时态（演示） ---------------- */
$('#liveChip').addEventListener('click',function(){
  const on=$('#liveCard').style.display==='none';
  $('#liveCard').style.display=on?'':'none';
  this.classList.toggle('on',on);
  const sp=this.querySelector('span');
  if(sp) sp.textContent=on?'隐藏充电中状态（演示）':'查看充电中状态（演示）';
  if(on) toast('已进入充电中实时态（演示数据）');
});

/* ---------------- 同步频率 ---------------- */
$$('#freqChips .chip').forEach(function(c){
  c.addEventListener('click',function(){
    $$('#freqChips .chip').forEach(function(x){ x.classList.remove('on'); });
    c.classList.add('on');
    toast('同步频率已设为 '+(c.dataset.freq==='0'?'手动':c.textContent.trim()));
  });
});

/* ---------------- 事件绑定 ---------------- */
$$('.trip[data-trip]').forEach(function(el){
  el.addEventListener('click',function(){
    pickTrip(el.dataset.trip);
    if(mode==='app') openDetail('trip');
  });
});
$$('.chg-row[data-chg]').forEach(function(el){
  el.addEventListener('click',function(){
    pickCharge(el.dataset.chg);
    if(mode==='app') openDetail('charge');
  });
});
$$('[data-close-detail]').forEach(function(b){
  b.addEventListener('click',function(){ closeDetail(b.dataset.closeDetail); });
});
$('#backBtn').addEventListener('click',function(){ go(lastTab||'overview'); });
$$('[data-sheet="cancel"]').forEach(function(b){ b.addEventListener('click',closeSheet); });
$('[data-sheet="ok"]').addEventListener('click',function(){
  const cb=sheetCb, vals={};
  $$('#sheetFields input').forEach(function(i){ vals[i.id]=i.value; });
  closeSheet();
  if(cb) cb(vals);
});
$('#sheetWrap').addEventListener('click',function(e){ if(e.target===$('#sheetWrap')) closeSheet(); });

document.addEventListener('keydown',function(e){
  if(e.key==='Escape'){
    if($('#sheetWrap').classList.contains('on')){ closeSheet(); return; }
    if(mode==='app'&&($('#tripDetail').classList.contains('open')||$('#cgCard').classList.contains('open'))){ closeDetails(); return; }
    if(demo!=='normal') setDemo('normal');
    return;
  }
  if(e.target.tagName==='INPUT') return;
  const n=parseInt(e.key,10);
  if(n>=1&&n<=ORDER.length){ go(ORDER[n-1]); }
});

/* ---------------- 演示控制条 ---------------- */
function closeDemo(){
  const bar=$('#demoBar'); bar.classList.remove('open');
  const tg=$('#demoToggle'); if(tg) tg.setAttribute('aria-expanded','false');
  document.body.classList.remove('demo-open');
}
$('#demoToggle').addEventListener('click',function(){
  const open=$('#demoBar').classList.toggle('open');
  this.setAttribute('aria-expanded',open?'true':'false');
  document.body.classList.toggle('demo-open',open);
});
document.addEventListener('click',function(e){
  if(window.innerWidth>960) return;
  const bar=$('#demoBar');
  if(bar.classList.contains('open') && !e.target.closest('#demoBar') && !e.target.closest('#demoToggle')) closeDemo();
});

/* ---------------- 初始化 ---------------- */
const params=new URLSearchParams(location.search);
if(params.get('chrome')==='0') document.body.classList.add('no-chrome');
const forced=params.get('mode');
if(forced==='app'||forced==='pc') setMode(forced);
else setMode(window.innerWidth<=820?'app':'pc');
setTheme(params.get('theme')==='light'?'light':'dark');

const h=(params.get('screen')||location.hash.replace('#','')).split('/');
if(h[0]&&TITLES[h[0]]) go(h[0],h[1],true);
else go('overview',null,true);
pickCharge((h[0]==='charging'&&CHARGES[h[1]])?h[1]:'c2');
pickTrip((h[0]==='drives'&&TRIPS[h[1]])?h[1]:'t1');

if(params.get('live')==='1'){
  $('#liveCard').style.display='';
  $('#liveChip').classList.add('on');
  const sp=$('#liveChip span'); if(sp) sp.textContent='隐藏充电中状态（演示）';
}
if(params.get('detail')==='1'&&mode==='app'&&(h[0]==='drives'||h[0]==='charging')){
  setTimeout(function(){ openDetail(h[0]==='drives'?'trip':'charge'); },160);
}

let rt=null;
window.addEventListener('resize',function(){
  clearTimeout(rt);
  rt=setTimeout(function(){
    layoutPhone();
    renderCharts();
  },160);
});
requestAnimationFrame(function(){ renderCharts(); setTimeout(renderCharts,240); });
})();

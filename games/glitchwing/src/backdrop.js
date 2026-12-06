/* GLITCHWING — menu backdrop
   640x360 pixel dusk, three planes: sky, sunlit plain, backlit dune. Static layers are baked once;
   only clouds, smoke, dust, flak, the beacon and the odd formation move. CSS upscales the canvas. */

const W = 640, H = 360, HORIZON = 200;
const BAYER = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]];

function makeCanvas(w,h){ const c = document.createElement('canvas'); c.width=w; c.height=h; return c; }
function dth(v, x, y, levels){
  const b = (BAYER[y&3][x&3] + 0.5)/16;
  const q = Math.round(v*(levels-1) + b)/(levels-1);
  return Math.max(0, Math.min(255, q*255));
}

/* ------------------------------------------------------------------ sky */
function makeSky(){
  const c = makeCanvas(W,H), g = c.getContext('2d');
  const img = g.createImageData(W,H), d = img.data;
  const stops = [
    [0.00, 9,11,26],
    [0.30, 24,19,42],
    [0.52, 62,34,50],
    [0.70, 126,56,52],
    [0.84, 190,86,54],
    [0.93, 226,124,62],
    [1.00, 248,168,96]
  ];
  const sunX = 470, sunY = 158;
  for (let y=0;y<HORIZON;y++){
    const t = y/(HORIZON-1);
    let i=0; while (i<stops.length-2 && t>stops[i+1][0]) i++;
    const a=stops[i], b=stops[i+1];
    const k=(t-a[0])/((b[0]-a[0])||1);
    const r=a[1]+(b[1]-a[1])*k, gg=a[2]+(b[2]-a[2])*k, bl=a[3]+(b[3]-a[3])*k;
    for (let x=0;x<W;x++){
      const dx=(x-sunX)/1.5, dy=(y-sunY);
      const dist=Math.sqrt(dx*dx+dy*dy);
      const glow=Math.exp(-dist/58)*0.55 + Math.exp(-dist/20)*0.40;
      const band=1+0.04*Math.sin(y*0.9+x*0.02);
      const o=(y*W+x)*4;
      d[o]  = dth(Math.min(255,r+glow*135*band)/255,x,y,15);
      d[o+1]= dth(Math.min(255,gg+glow*88*band)/255,x,y,15);
      d[o+2]= dth(Math.min(255,bl+glow*32*band)/255,x,y,15);
      d[o+3]=255;
    }
  }
  g.putImageData(img,0,0);
  g.save();
  g.beginPath(); g.arc(sunX,sunY,26,0,Math.PI*2); g.clip();
  g.fillStyle='#FFE7BD'; g.fillRect(sunX-27,sunY-27,54,54);
  g.fillStyle='#FFC98A';
  for (let i=0;i<10;i++) if (i%2===0) g.fillRect(sunX-27, sunY-24+i*5, 54, 2);
  g.restore();
  return c;
}

/* ------------------------------------------------------------------ far ridge */
function makeFar(){
  const c = makeCanvas(W,H), g = c.getContext('2d');

  /* three ranges, back to front, each hazier and darker than the one behind it */
  function range(opt){
    const top = [];
    for (let x=0;x<W;x++){
      let y = opt.base;
      y += opt.a1*Math.sin(x*opt.f1 + opt.p1)
         + opt.a2*Math.sin(x*opt.f2 + opt.p2)
         + opt.a3*Math.sin(x*opt.f3 + opt.p3);
      for (const p of opt.peaks) if (x > p[0] && x < p[1]) y -= p[2]*Math.sin(((x-p[0])/(p[1]-p[0]))*Math.PI);
      for (const p of (opt.dips || [])) if (x > p[0] && x < p[1]) y += p[2]*Math.sin(((x-p[0])/(p[1]-p[0]))*Math.PI);
      top[x] = Math.round(y);
    }
    // body, with a dithered haze gradient toward the valley floor
    for (let x=0;x<W;x++){
      const topY = top[x];
      const foot = HORIZON + 8;
      for (let y=topY; y<foot; y++){
        const t = (y - topY) / Math.max(1, foot - topY);
        const d = dth(t*0.55, x, y, 8) / 255;
        g.fillStyle = mixHex(opt.top, opt.foot, d);
        g.fillRect(x, y, 1, 1);
      }
      g.fillStyle = opt.foot;
      g.fillRect(x, foot, 1, H - foot);
    }
    // sun-side rim light along the crest
    for (let x=0;x<W;x++){
      const s = top[Math.min(W-1,x+1)] - top[x];
      if (s <= 0){ g.fillStyle = opt.rim; g.fillRect(x, top[x], 1, 1); }
    }
  }

  range({ base: HORIZON-30, a1: 9, f1: 0.0085, p1: 0.8, a2: 5, f2: 0.021, p2: 2.4, a3: 2, f3: 0.05, p3: 1.1,
          peaks: [[60,190,12],[300,430,18],[520,610,22],[640,700,14]],
          dips: [[430,560,10]],
          top: '#5A3E52', foot: '#6E4A56', rim: '#C07C5C' });
  range({ base: HORIZON-18, a1: 8, f1: 0.0105, p1: 1.2, a2: 4.5, f2: 0.028, p2: 0.4, a3: 2.5, f3: 0.067, p3: 2.1,
          peaks: [[330,440,14],[545,625,20]],
          dips: [[440,545,16]],
          top: '#412B3E', foot: '#563646', rim: '#B06A50' });
  range({ base: HORIZON-8, a1: 6, f1: 0.013, p1: 2.1, a2: 3.5, f2: 0.033, p2: 1.7, a3: 2, f3: 0.08, p3: 0.6,
          peaks: [[180,300,10]],
          top: '#2A1C2C', foot: '#3A2836', rim: '#8A5244' });

  return c;
}

/* blend two #rrggbb colours */
function mixHex(a, b, t){
  const pa = parseInt(a.slice(1),16), pb = parseInt(b.slice(1),16);
  const r = Math.round(((pa>>16)&255)*(1-t) + ((pb>>16)&255)*t);
  const g = Math.round(((pa>>8)&255)*(1-t) + ((pb>>8)&255)*t);
  const bl = Math.round((pa&255)*(1-t) + (pb&255)*t);
  return 'rgb(' + r + ',' + g + ',' + bl + ')';
}

/* ------------------------------------------------------------------ sunlit plain */
function makePlain(far){
  const c = makeCanvas(W,H), g = c.getContext('2d');
  const img = g.createImageData(W,H), d = img.data;
  for (let y=HORIZON-2; y<H; y++){
    const t = Math.max(0,(y-HORIZON)/68);
    const r = 168 - t*62, gg = 110 - t*42, bl = 78 - t*30;
    for (let x=0;x<W;x++){
      const o=(y*W+x)*4;
      d[o]  = dth(Math.max(0,r)/255,x,y,11);
      d[o+1]= dth(Math.max(0,gg)/255,x,y,11);
      d[o+2]= dth(Math.max(0,bl)/255,x,y,11);
      d[o+3]=255;
    }
  }
  g.putImageData(img,0,0);

  // haze band so the ridge meets the plain without a hard seam
  for (let i=0;i<10;i++){
    g.globalAlpha = 0.10 - i*0.009;
    g.fillStyle = '#F0B078';
    g.fillRect(0, HORIZON-2+i, W, 1);
  }
  g.globalAlpha = 1;

  // scrub
  for (let i=0;i<420;i++){
    const x=(i*89)%W, y=HORIZON+3+((i*47)%60);
    if (i%5===0){ g.fillStyle='rgba(46,28,16,0.30)'; g.fillRect(x,y,2,1); }
    else { g.fillStyle='rgba(240,186,124,0.22)'; g.fillRect(x,y,1,1); }
  }

  // road from the village toward the strip
  for (let i=0;i<150;i++){
    const k=i/150;
    const x=330+k*204, y=HORIZON+6+k*k*46;
    g.fillStyle='rgba(64,40,24,0.42)';
    g.fillRect(Math.round(x),Math.round(y),1,1);
    if (i%9===0){ g.fillStyle='rgba(230,176,120,0.18)'; g.fillRect(Math.round(x),Math.round(y)+1,1,1); }
  }

  // village on the plain
  const vill = [[392,206,14,9],[410,210,10,7],[425,204,8,11],[380,212,9,6]];
  for (const b of vill){
    g.fillStyle='#3A2A24';
    g.fillRect(b[0], b[1], b[2], b[3]);
    g.fillStyle='rgba(240,190,130,0.35)';
    g.fillRect(b[0], b[1], b[2], 1);
    g.fillStyle='rgba(0,0,0,0.35)';
    g.fillRect(b[0]+2, b[1]+2, 1, 1);
    g.fillRect(b[0]+5, b[1]+3, 1, 1);
  }
  // radio mast beside the village
  g.fillStyle='#3A2A24';
  g.fillRect(436, 196, 1, 18);
  g.fillRect(433, 202, 7, 1);
  g.fillRect(434, 198, 5, 1);

  // two oil derricks
  for (const dx of [500, 530]){
    g.fillStyle='#3A2A24';
    g.fillRect(dx, 200, 1, 12);
    g.fillRect(dx-3, 200, 7, 1);
    g.fillRect(dx-2, 203, 5, 1);
    g.fillRect(dx-1, 206, 3, 1);
  }
  return c;
}

/* ------------------------------------------------------------------ backlit dune */
const CP = [[0,286],[110,276],[220,262],[330,252],[430,257],[520,244],[590,250],[640,256]];
function crestY(x){
  let i = 0;
  while (i < CP.length-2 && x > CP[i+1][0]) i++;
  const a = CP[i], b = CP[i+1];
  const t = (x-a[0])/((b[0]-a[0])||1);
  const k = (1 - Math.cos(t*Math.PI))/2;
  return a[1] + (b[1]-a[1])*k;
}

function makeDune(){
  const c = makeCanvas(W,H), g = c.getContext('2d');
  const img = g.createImageData(W,H), d = img.data;
  const top=[]; for (let x=0;x<W;x++) top[x]=crestY(x);
  for (let y=0;y<H;y++){
    for (let x=0;x<W;x++){
      const o=(y*W+x)*4;
      if (y < top[x]){ d[o+3]=0; continue; }
      const k = Math.min(1,(y-top[x])/92);
      const r = 74-k*54, gg = 46-k*32, bl = 30-k*20;
      d[o]  = dth(r/255,x,y,13);
      d[o+1]= dth(gg/255,x,y,13);
      d[o+2]= dth(bl/255,x,y,13);
      d[o+3]=255;
    }
  }
  g.putImageData(img,0,0);
  // rim light on the crest (sun behind)
  for (let x=0;x<W;x++){
    const s = top[Math.min(W-1,x+1)] - top[x];
    g.fillStyle = s >= 0 ? '#D9A05C' : '#B8844C';
    g.fillRect(x, top[x], 1, 1);
    if (Math.abs(s) > 2){ g.fillStyle='rgba(240,190,120,0.18)'; g.fillRect(x, top[x]+1, 1, 1); }
  }
  // wind ripples following the crest
  for (let r=0;r<7;r++){
    for (let x=0;x<W;x++){
      const y = top[x] + 12 + r*12 + Math.round(3*Math.sin(x*0.03+r*1.7));
      if (y>=H) continue;
      const lit = ((x+r*37) % 9) < 5;
      g.fillStyle = lit ? 'rgba(220,164,100,0.13)' : 'rgba(18,10,8,0.22)';
      g.fillRect(x,y,1,1);
    }
  }
  for (let i=0;i<1400;i++){
    const x=(i*97)%W;
    const y=top[x]+2+((i*53)%Math.max(1,H-top[x]-3));
    g.fillStyle = (i%3===0) ? 'rgba(232,193,121,0.06)' : 'rgba(0,0,0,0.12)';
    g.fillRect(x,y,1,1);
  }
  return c;
}

/* ------------------------------------------------------------------ foreground */
function palm(g, x, y, s, lean){
  const h=Math.round(16*s);
  for (let i=0;i<h;i++){
    const t=i/h;
    const px=x+Math.round(lean*t*t*5*s);
    g.fillStyle='#0C090C';
    g.fillRect(px, y-i, Math.max(1,Math.round(s*1.2)), 1);
  }
  const cx=x+Math.round(lean*1.6*s), cy=y-h;
  for (let b=0;b<10;b++){
    const ang=-Math.PI+(b/9)*Math.PI;
    const L=(7.5+2.6*Math.sin(b*1.7+0.6))*s;
    for (let i=1;i<=L;i++){
      const t=i/L;
      const px=cx+Math.cos(ang)*i*1.28;
      const py=cy+Math.sin(ang)*i*0.40+t*t*L*0.58;
      g.fillStyle='#0C090C';
      g.fillRect(Math.round(px), Math.round(py), Math.max(1,Math.round(s*0.95)), Math.max(1,Math.round(s*0.6)));
      if (i>L*0.7 && b<5){ g.fillStyle='rgba(240,170,96,0.09)'; g.fillRect(Math.round(px), Math.round(py)-1, 1, 1); }
    }
  }
  g.fillStyle='#0C090C';
  g.fillRect(cx-2, cy-2, 4, 3);
  g.fillRect(cx-3, cy-1, 6, 1);
}

function makeNear(){
  const c = makeCanvas(W,H), g = c.getContext('2d');
  const top=[];
  for (let x=0;x<W;x++) top[x]=Math.round(334 + 8*Math.sin(x*0.012+2.4) + 4*Math.sin(x*0.039+0.9));
  for (let x=0;x<W;x++){
    g.fillStyle='#0B0709';
    g.fillRect(x, top[x], 1, H-top[x]);
    g.fillStyle='rgba(240,190,120,0.14)';
    g.fillRect(x, top[x], 1, 1);
  }
  // a convoy on the road — small, but it says the desert is occupied
  const truck = function(tx, ty){
    g.fillStyle='#241812';
    g.fillRect(tx, ty, 7, 2);
    g.fillRect(tx+5, ty-1, 2, 1);
    g.fillStyle='#120C0A';
    g.fillRect(tx, ty+2, 1, 1); g.fillRect(tx+3, ty+2, 1, 1); g.fillRect(tx+6, ty+2, 1, 1);
    g.fillStyle='rgba(232,193,121,0.18)';
    g.fillRect(tx+1, ty-1, 3, 1);
  };
  truck(452, 236);
  truck(470, 244);
  truck(486, 250);
  return c;
}

/* ------------------------------------------------------------------ clouds */
function makeCloud(w,h,seed){
  const c=makeCanvas(w,h), g=c.getContext('2d');
  for (let i=0;i<w;i++){
    const n=Math.sin(i*0.19+seed)*0.5+Math.sin(i*0.061+seed*2)*0.5;
    const hh=Math.max(1,Math.round(1+(n+1)*1.5));
    g.fillStyle = i%3===0 ? 'rgba(255,176,116,0.16)' : 'rgba(206,138,110,0.11)';
    g.fillRect(i, Math.round(h/2-hh/2), 1, hh);
  }
  return c;
}

/* ------------------------------------------------------------------ smoke */
const SMOKE = [{x:238,s:0.9,p:0.0},{x:352,s:1.15,p:1.7},{x:556,s:1.0,p:3.1}];

/* the painted sky and the mountain ridge on their own, for compositing behind the title scene.
   The ridge's base sits on y = HORIZON (200 of 360). */
export function paintedHorizon(){
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.drawImage(makeSky(), 0, 0);
  g.drawImage(makeFar(), 0, 0);
  return c;
}

export function createBackdrop(canvas, opts){
  const o=opts||{};
  const ctx=canvas.getContext('2d',{alpha:false});
  canvas.width=W; canvas.height=H;

  const sky=makeSky(), far=makeFar(), plain=makePlain(), dune=makeDune(), near=makeNear();
  const clouds=[makeCloud(130,11,1.2), makeCloud(180,13,3.4), makeCloud(96,9,5.1)];
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const dust=[]; for (let i=0;i<44;i++) dust.push({x:Math.random()*W,y:205+Math.random()*120,vx:5+Math.random()*13,vy:-0.6-Math.random()*2,l:30+Math.random()*70,p:Math.random()*6.28});

  let flak=null, flakAt=3, jets=null, jetAt=12, hero=null, heroAt=6, t=0, raf=0, last=0, focus=0.5, alive=false;

  function drawClouds(){
    for (let i=0;i<clouds.length;i++){
      const sp=2.5+i*2.2;
      const cx=((t*sp+i*260)%(W+260))-130;
      ctx.globalAlpha=0.95-i*0.2;
      ctx.drawImage(clouds[i], Math.round(cx), 78+i*30);
    }
    ctx.globalAlpha=1;
  }

  function drawSmoke(dt){
    for (const s of SMOKE){
      for (let i=0;i<26;i++){
        const age=((t*0.10 + i/26 + s.p) % 1);
        const y = HORIZON - 2 - age*118*s.s;
        const x = s.x + age*46*s.s + Math.sin(age*7+s.p)*4;
        const r = 1 + age*4.2*s.s;
        ctx.globalAlpha = (1-age)*0.30;
        ctx.fillStyle = age<0.25 ? '#3A2B30' : '#2A2228';
        ctx.fillRect(Math.round(x-r/2), Math.round(y), Math.max(1,Math.round(r)), Math.max(1,Math.round(r*0.7)));
      }
    }
    ctx.globalAlpha=1;
  }

  function drawFlak(dt){
    if (!flak && t>flakAt){ flakAt=t+5+Math.random()*7; flak={x:300+Math.random()*280,y:52+Math.random()*84,n:2+Math.floor(Math.random()*2),age:0}; }
    if (!flak) return;
    flak.age+=dt;
    if (flak.age>2.4){ flak=null; return; }
    const a=flak.age;
    for (let i=0;i<flak.n;i++){
      const bx=flak.x+i*8-flak.n*4, by=flak.y+(i%2)*5, r=2+a*7;
      if (a<0.45){
        ctx.globalAlpha=1-a*1.7;
        ctx.fillStyle='#FFE9B8'; ctx.fillRect(Math.round(bx-r*0.3),Math.round(by-r*0.3),Math.max(1,Math.round(r)),Math.max(1,Math.round(r)));
        ctx.fillStyle='#FF9C46'; ctx.fillRect(Math.round(bx-r),Math.round(by-r*0.4),Math.max(1,Math.round(r*2)),1);
      }
      ctx.globalAlpha=Math.max(0,0.45-a*0.28);
      ctx.fillStyle='#4A3A32';
      for (let k=0;k<3;k++) ctx.fillRect(Math.round(bx-2+k*2),Math.round(by-a*9+k*2),1,1);
    }
    ctx.globalAlpha=1;
  }

  function drawJets(dt){
    if (!jets && t>jetAt){ jetAt=t+26+Math.random()*20; jets={x:W+30,y:64+Math.random()*46,v:38+Math.random()*16,trail:[]}; }
    if (!jets) return;
    jets.x-=jets.v*dt;
    jets.trail.push([jets.x+9,jets.y+2]);
    if (jets.trail.length>26) jets.trail.shift();
    ctx.globalAlpha=0.22; ctx.fillStyle='#C9D0D8';
    for (const p of jets.trail) ctx.fillRect(Math.round(p[0]),Math.round(p[1]),1,1);
    ctx.globalAlpha=1;
    for (let k=0;k<3;k++){
      const x=Math.round(jets.x + k*11), y=Math.round(jets.y + k*3);
      ctx.fillStyle='#0A0810';
      ctx.fillRect(x,y,6,1); ctx.fillRect(x+2,y-1,3,1); ctx.fillRect(x+3,y+1,2,1);
      ctx.fillStyle='#8A939D'; ctx.fillRect(x+6,y,2,1);
    }
    if (jets.x<-70) jets=null;
  }

  function drawDust(dt){
    for (const p of dust){
      p.x+=p.vx*dt; p.y+=p.vy*dt+Math.sin(t*1.3+p.p)*0.07;
      if (p.x>W+6){ p.x=-6; p.y=205+Math.random()*120; }
      if (p.y<198) p.y=330;
      ctx.globalAlpha=0.08+0.18*Math.abs(Math.sin(t*0.7+p.p));
      ctx.fillStyle='#F0C88A'; ctx.fillRect(p.x|0,p.y|0,1,1);
    }
    ctx.globalAlpha=1;
  }


  function drawHero(dt){
    if (!hero && t > heroAt){
      heroAt = t + 30 + Math.random()*14;
      hero = { x: W + 40, y: 184 + Math.random()*10, v: 34 };
    }
    if (!hero) return;
    hero.x -= hero.v*dt;
    const x = Math.round(hero.x), y = Math.round(hero.y);
    // silhouette: delta wings, twin tails, nose
    ctx.fillStyle = '#1A1016';
    ctx.fillRect(x, y+4, 26, 2);          // fuselage
    ctx.fillRect(x+22, y+4, 7, 1);        // nose
    ctx.fillRect(x+24, y+5, 4, 1);
    ctx.fillRect(x+14, y+3, 7, 1);        // spine / canopy
    ctx.fillRect(x+16, y+2, 4, 1);
    // delta wing sweeping back
    for (let i=0;i<9;i++){
      ctx.fillRect(x+6+i, y+5+Math.floor(i*0.55), 7-i, 1);
    }
    // twin tails
    ctx.fillRect(x+3, y+1, 1, 4);
    ctx.fillRect(x+6, y+0, 1, 5);
    // sun-side rim
    ctx.fillStyle = 'rgba(255,210,150,0.55)';
    ctx.fillRect(x+22, y+4, 7, 1);
    ctx.fillRect(x+14, y+3, 7, 1);
    // heat trail
    ctx.fillStyle = 'rgba(255,196,140,0.10)';
    ctx.fillRect(x+27, y+4, 3, 1);
    if (hero.x < -50) hero = null;
  }

  function drawBeacon(){
    if (Math.sin(t*2.2)>0.5){ ctx.fillStyle='#FF6B5A'; ctx.fillRect(559,HORIZON-37,1,1); }
    ctx.fillStyle='#20161F'; ctx.fillRect(559,HORIZON-36,1,6);
    ctx.fillRect(556,HORIZON-31,7,1);
  }

  function frame(ts){
    if (!alive) return;
    const dt=Math.min(0.05,(ts-last)/1000||0.016); last=ts; t+=dt;
    const par = reduce?0:(focus-0.5)*12;

    ctx.drawImage(sky,0,0);
    if (!reduce) drawClouds();

    const farX=Math.round(-par*0.3);
    ctx.drawImage(far,farX,0);
    if (!reduce){
      for (let i=0;i<5;i++){
        const y=HORIZON-12+i*4;
        const dx=Math.round(Math.sin(t*1.6+i*1.4)*2);
        ctx.drawImage(far,0,y,W,3,farX+dx,y,W,3);
      }
    }
    if (!reduce) drawSmoke(dt);
    drawBeacon();

    ctx.drawImage(plain, Math.round(-par*0.6), 0);
    if (!reduce) drawHero(dt);
    drawFlak(dt);
    if (!reduce) drawJets(dt);

    ctx.drawImage(dune, Math.round(-par*0.9), 0);
    ctx.drawImage(near, Math.round(-par*1.2), 0);
    if (!reduce) drawDust(dt);

    raf=requestAnimationFrame(frame);
  }

  return {
    start(){ if(alive) return; alive=true; last=performance.now(); raf=requestAnimationFrame(frame); },
    stop(){ alive=false; cancelAnimationFrame(raf); },
    setFocus(v){ focus=Math.max(0,Math.min(1,v)); },
  };
}
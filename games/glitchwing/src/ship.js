/* Generated from assets/ship/kestrel/kestrel-v0.html — the Kestrel voxel model and its
   software rasterizer, re-used for the loadout turntable. Do not hand-edit the model here:
   change kestrel-v0.html, re-export, then paste. */

/* ---------------- palette ---------------- */
var BASES=[
  [232,238,246], // 0 hull white
  [186,196,208], // 1 hull light
  [146,158,172], // 2 hull grey
  [96,106,120],  // 3 panel dark
  [54,60,72],    // 4 near black
  [50,124,232],  // 5 canopy blue
  [124,214,255], // 6 canopy glint
  [198,44,52],   // 7 red
  [255,150,52],  // 8 engine orange
  [242,196,96],  // 9 amber
  [30,34,42]     // 10 black
];
function ramp(r,g,b){
  return [
    [Math.max(6,Math.round(r*.30+6)), Math.round(g*.34+8), Math.round(b*.46+14)],
    [Math.round(r*.56), Math.round(g*.60), Math.round(b*.72)],
    [r,g,b],
    [Math.min(255,Math.round(r*1.09+9)), Math.min(255,Math.round(g*1.09+9)), Math.min(255,Math.round(b*1.07+7))],
    [Math.min(255,Math.round(r*1.22+26)), Math.min(255,Math.round(g*1.22+24)), Math.min(255,Math.round(b*1.16+22))]
  ];
}
var PAL=BASES.map(function(c){return ramp(c[0],c[1],c[2]);});
function px(r,g,b){ return (255<<24)|(b<<16)|(g<<8)|r; }
var P32=PAL.map(function(f){return f.map(function(c){return px(c[0]|0,c[1]|0,c[2]|0);});});

/* ---------------- voxel body ---------------- */
var NOZ=[];
var V={}, K=function(x,y,z){return x+','+y+','+z;};
function put(x,y,z,c){ if(x<-32||x>32||y<-10||y>16||z<-36||z>36) return; V[K(x,y,z)]=c; }
function has(x,y,z){ return V[K(x,y,z)]!==undefined; }

/* fuselage loft: z -> [hw, hh, cy] */
var PROF=[
  [ 32, 0.4,0.35, 0.0],
  [ 28, 1.1,0.9,  0.0],
  [ 23, 2.2,1.6,  0.1],
  [ 18, 3.3,2.2,  0.2],
  [ 13, 4.3,2.7,  0.3],
  [  8, 5.0,3.0,  0.3],
  [  2, 5.4,3.1,  0.2],
  [ -5, 5.3,3.0,  0.1],
  [-12, 5.0,2.9,  0.0],
  [-19, 4.5,2.7, -0.1],
  [-25, 3.9,2.4, -0.2],
  [-29, 3.4,2.0, -0.3]
];
function prof(z){
  if(z>=PROF[0][0]) return PROF[0];
  var n=PROF.length-1;
  if(z<=PROF[n][0]) return PROF[n];
  for(var i=0;i<n;i++){
    var a=PROF[i], b=PROF[i+1];
    if(z<=a[0] && z>=b[0]){
      var t=(a[0]-z)/(a[0]-b[0]);
      return [z, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t];
    }
  }
  return PROF[0];
}
for(var z=-29; z<=32; z++){
  var p=prof(z), hw=p[1], hh=p[2], cy=p[3];
  for(var x=-Math.ceil(hw); x<=Math.ceil(hw); x++){
    for(var y=Math.floor(cy-hh-0.4); y<=Math.ceil(cy+hh+0.4); y++){
      var nx=Math.abs(x)/(hw||1), ny=Math.abs(y-cy)/(hh||1);
      var e=Math.pow(nx,2.8)+Math.pow(ny,2.8);
      if(e<=1.0){
        var c;
        if(ny>0.80) c=0;
        else if(ny>0.55) c=1;
        else if(y-cy< -hh*0.45) c=3;
        else c=1;
        if(y-cy>hh*0.9 && Math.abs(x)<hw*0.6) c=0;
        put(x,y,z,c);
      }
    }
  }
}
/* nose radome */
for(var z2=26; z2<=31; z2++){
  var p2=prof(z2), rr=Math.max(0.6, p2[1]);
  for(var x2=-Math.ceil(rr);x2<=Math.ceil(rr);x2++)
    for(var y2=-Math.ceil(rr);y2<=Math.ceil(rr);y2++){
      var dy2=y2-p2[3];
      if(x2*x2+dy2*dy2<=rr*rr) put(x2,y2,z2, 4);
    }
}
put(0,0,32,4); put(0,0,33,7);

/* canopy: long low bubble */
for(var zc=7; zc<=21; zc++){
  var kc=(zc-7)/14;
  var wc=3.0*Math.sin(Math.PI*(0.20+0.72*kc));
  var hc=2.2*Math.sin(Math.PI*(0.16+0.72*kc));
  var pc=prof(zc);
  var baseY=Math.round(pc[3]+pc[2]*0.62);
  for(var xc=-Math.ceil(wc);xc<=Math.ceil(wc);xc++){
    for(var yc=baseY; yc<=baseY+Math.ceil(hc); yc++){
      var dx=xc/(wc||1), dy=(yc-baseY)/(hc||1);
      var d=dx*dx+dy*dy;
      if(d<=1.02){
        var cc=5;
        if(dy>0.5 && dx<0.5 && zc<18) cc=6;
        put(xc,yc,zc,cc);
      }
    }
  }
}
/* canopy ribs */
for(var xf=-4;xf<=4;xf++){ put(xf,Math.round(prof(7)[3]+prof(7)[2]*0.62)+1,7,3); }
for(var yf=1;yf<=3;yf++){ put(0,Math.round(prof(7)[3]+prof(7)[2]*0.62)+yf,7,3); }
for(var xf2=-3;xf2<=3;xf2++){ put(xf2,Math.round(prof(14)[3]+prof(14)[2]*0.62)+2,14,3); }

/* LERX strakes: nose -> wing root */
for(var lz=6; lz<=22; lz++){
  var lt=(lz-6)/16;
  var lw=Math.round(2.2+ (1-lt)*3.6);
  for(var lx=0; lx<=lw; lx++){
    var ly=Math.round(prof(lz)[3]-0.5);
    put(lx,ly,lz,0); put(-lx,ly,lz,0);
    put(lx,ly-1,lz,2); put(-lx,ly-1,lz,2);
  }
}

/* main wing: clipped delta */
function wingY(wx){ return -1 - Math.round(wx*0.05); }
for(var wx=5; wx<=24; wx++){
  var t=(wx-5)/19;
  var le = 8.5 - t*10.0 - Math.pow(t,3)*3.0;
  var te = -11 + t*0.6 + Math.pow(t,2)*2.2;
  var wy = wingY(wx);
  for(var wz=Math.round(te); wz<=Math.round(le); wz++){
    for(var s=0;s<2;s++){
      var sx=s?-wx:wx;
      put(sx,wy,wz, (wz>le-1)?2:0);
      put(sx,wy-1,wz, 3);
      if(t<0.35) put(sx,wy-2,wz,3);
    }
  }
  put(wx,wy,Math.round(le),2); put(-wx,wy,Math.round(le),2);
}
/* wing panel seams */
for(var wz2=7; wz2<=23; wz2+=4){
  var t2=(wz2-5)/19, le2=Math.round(8-t2*11.5), te2=Math.round(-10+t2*0.5), wy2=wingY(wz2);
  for(var zz=te2+1; zz<=le2-1; zz++){ if(((zz-te2)%6)===0){ put(wz2,wy2,zz,2); put(-wz2,wy2,zz,2); } }
}
/* red wingtip bands */
for(var wx3=21; wx3<=23; wx3++){
  var t3=(wx3-5)/19, le3=Math.round(8-t3*11.5), te3=Math.round(-10+t3*0.5), wy3=wingY(wx3);
  for(var z3=te3; z3<=le3; z3++){ put(wx3,wy3,z3,7); put(-wx3,wy3,z3,7); }
}
/* wing fences */
for(var wf=11; wf<=17; wf+=6){
  var tf=(wf-5)/19, lf=Math.round(8-tf*11.5), wyf=wingY(wf);
  put(wf,wyf+1,lf-1,2); put(-wf,wyf+1,lf-1,2);
}
/* underwing missiles */
var mmy=wingY(14)-2;
for(var mz=2; mz<=9; mz++){
  put(14,mmy,mz,1); put(14,mmy-1,mz,2); put(-14,mmy,mz,1); put(-14,mmy-1,mz,2);
}
put(14,mmy,10,7); put(-14,mmy,10,7);
put(14,mmy,1,3); put(-14,mmy,1,3);

/* canards */
for(var cx=1; cx<=9; cx++){
  var ct=cx/9;
  var cle=17-ct*3.5, cte=12-ct*1.5, cdy=Math.round(prof(15)[3]-0.8);
  for(var cz=Math.round(cte); cz<=Math.round(cle); cz++){
    put(cx,cdy,cz,0); put(-cx,cdy,cz,0);
    if(cx>3){ put(cx,cdy-1,cz,2); put(-cx,cdy-1,cz,2); }
  }
}

/* twin canted tails */
for(var sgn=-1; sgn<=1; sgn+=2){
  for(var ty=2; ty<=12; ty++){
    var tx=sgn*(7+Math.round((ty-2)*0.42));
    var tle=-8-ty*0.55, tte=-19+ty*0.10;
    for(var tz=Math.round(tte); tz<=Math.round(tle); tz++){
      put(tx,ty,tz, 0);
      put(tx+(sgn>0?0:-1),ty,tz, 2);
      put(tx,ty,tz, (ty>9?7:(ty>7?0:1)));
    }
  }
  for(var ty2=2;ty2<=11;ty2++){
    var tx2=sgn*(7+Math.round((ty2-2)*0.42));
    put(tx2,ty2,Math.round(-19+ty2*0.10)+1,3);
  }
}

/* engine nacelles + nozzles */
for(var sgn2=-1; sgn2<=1; sgn2+=2){
  for(var ez=-29; ez<=-12; ez++){
    var rad=(ez<-26)?2.7:(ez<-14?3.0:3.3);
    for(var ax=-4;ax<=4;ax++)
      for(var ay=-4;ay<=4;ay++){
        var dd=ax*ax+ay*ay;
        if(dd<=rad*rad){
          var c2=dd>rad*rad-1.6?3:2;
          if(ay<-1) c2=3;
          put(sgn2*7+ax,-1+ay,ez,c2);
        }
      }
  }
  for(var ax2=-3;ax2<=3;ax2++) for(var ay2=-3;ay2<=3;ay2++){
    var d2=ax2*ax2+ay2*ay2;
    if(d2<=10){
      var nz=sgn2*7+ax2, ny2=-1+ay2;
      if(d2>=7.0) put(nz,ny2,-30,3);
      else if(d2>=3.6) put(nz,ny2,-30,4);
      else if(d2>=1.3) put(nz,ny2,-30,9);
      else put(nz,ny2,-30,8);
    }
  }
  NOZ.push([sgn2*7,-1,-30]);
}

/* intakes */
for(var sgn3=-1; sgn3<=1; sgn3+=2){
  for(var iz=1; iz<=8; iz++){
    for(var ix=0; ix<=2; ix++)
      for(var iy=-3; iy<=-1; iy++){
        put(sgn3*(5+ix),iy,iz, (iy===-3||ix===2)?4:3);
      }
  }
}
/* dorsal spine + red flash */
for(var gz=-6; gz<=4; gz++){
  var ph=prof(gz), sy=Math.round(ph[3]+ph[2]*0.72);
  put(0,sy,gz,1); put(-0,gz>0?sy+1:sy,gz,2);
}
for(var gz3=-3; gz3<=3; gz3++){ put(0,Math.round(prof(gz3)[3]+prof(gz3)[2]*0.72)+1,gz3,7); }

/* panel-noise pass: subtle tonal break-up on white hull */
(function(){
  for(var k in V){
    var q=k.split(','), X=+q[0], Y=+q[1], Z=+q[2];
    var c=V[k];
    if(c!==0 && c!==1) continue;
    var h=Math.floor((X*13+Z*7+Y*3)*0.37)%11;
    var zone = Z>18 ? 0 : (Z>4 ? 1 : (Z>-14 ? 2 : 3));
    if(h===0 && c===0) V[k]=1;
    else if(h===4 && c===1) V[k]=1;
    else if(zone>=2 && h===5 && c===0) V[k]=1;
    else if(zone===3 && h>=7 && c===0) V[k]=2;
    if((Z%9===0) && Y>0 && c<=1) V[k]=2;
  }
})();

/* ---------------- faces ---------------- */
var DIRS=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
var LX=-0.46, LY=0.76, LZ=0.46;
var ln=Math.hypot(LX,LY,LZ); LX/=ln; LY/=ln; LZ/=ln;
function ao(x,y,z){
  var c=0;
  for(var i=-1;i<=1;i++)for(var j=-1;j<=1;j++)for(var k=-1;k<=1;k++){
    if((i|j|k)===0) continue;
    if(has(x+i,y+j,z+k)) c++;
  }
  return c;
}
var FACES=[];
for(var kk in V){
  var pp=kk.split(','), fx=+pp[0], fy=+pp[1], fz=+pp[2];
  var ci=V[kk], a=ao(fx,fy,fz);
  for(var di=0; di<6; di++){
    var d=DIRS[di];
    if(has(fx+d[0],fy+d[1],fz+d[2])) continue;
    var lum = d[0]*LX+d[1]*LY+d[2]*LZ;
    var s = 1.95 + lum*2.15;
    if(d[1]>0) s+=0.10;
    if(a>17) s-=(a-17)*0.14;
    s = Math.max(0,Math.min(4,Math.round(s)));
    FACES.push(fx,fy,fz,di,ci,s);
  }
}

/* ---------------------------------------------------------------- turntable */
const W = 480, H = 300;
const buf = new Uint32Array(W*H), zb = new Float32Array(W*H);
const rgb = (r,g,b) => (255<<24)|(b<<16)|(g<<8)|r;

let BG = null;
function buildBG(){
  const bg = new Uint32Array(W*H);
  const cx = W/2, cy = H*0.44, floorY = H*0.70;
  for (let y=0;y<H;y++){
    for (let x=0;x<W;x++){
      const t = y/H;
      let r = 10 + t*6, g = 12 + t*7, b = 17 + t*8;

      // warm halo behind the airframe
      const hx = (x-cx)/230, hy = (y-cy)/150;
      const halo = Math.exp(-Math.sqrt(hx*hx+hy*hy)*2.4)*0.42;
      r += halo*128; g += halo*66; b += halo*28;

      // hangar floor: darker, with a lit pool under the jet
      if (y > floorY){
        const k = (y-floorY)/(H-floorY);
        r = 12 + k*3; g = 12 + k*3; b = 15 + k*4;
        const ex = (x-cx)/250, ey = (y-(floorY+10))/34;
        const e = Math.sqrt(ex*ex+ey*ey);
        if (e < 1.15){
          const p = Math.max(0, 1-e);
          r += p*34; g += p*22; b += p*11;
        }
        if (e < 1.15 && ((y-floorY) % 15 === 0 || Math.abs((x-cx) % 60) < 1)){
          r += 5; g += 6; b += 8;
        }
      }

      // corner vignette
      const vx = (x-cx)/(W*0.70), vy = (y-H*0.50)/(H*0.70);
      const v = 1 - 0.42*Math.min(1, Math.sqrt(vx*vx+vy*vy));
      r *= v; g *= v; b *= v;

      const b4 = [[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]][y&3][x&3]/16;
      const q = (val) => Math.max(0, Math.min(255, Math.round((val/255*13 + b4)/13*255)));
      bg[y*W+x] = rgb(q(r), q(g), q(b));
    }
  }
  // contact shadow
  for (let y=0;y<H;y++){
    for (let x=0;x<W;x++){
      const ex = (x-cx)/150, ey = (y-(H*0.80))/16;
      const e = Math.sqrt(ex*ex+ey*ey);
      if (e < 1){
        const a = (1-e)*0.55;
        const o = y*W+x;
        const c = bg[o];
        const r = (c & 255) * (1-a), g = ((c>>8) & 255) * (1-a), b = ((c>>16) & 255) * (1-a);
        bg[o] = rgb(r|0, g|0, b|0);
      }
    }
  }
  BG = bg;
}
const CV = document.createElement('canvas'); CV.width = W; CV.height = H;
const CX = CV.getContext('2d');
const IMG = CX.createImageData(W, H);
const OUT = new Uint32Array(IMG.data.buffer);

const CAMZ = 112, FOCAL = 460;
const U2 = [], V2 = [], N2 = [];
U2[0]=[0,1,0];  V2[0]=[0,0,1];  N2[0]=[1,0,0];
U2[1]=[0,1,0];  V2[1]=[0,0,-1]; N2[1]=[-1,0,0];
U2[2]=[1,0,0];  V2[2]=[0,0,1];  N2[2]=[0,1,0];
U2[3]=[1,0,0];  V2[3]=[0,0,-1]; N2[3]=[0,-1,0];
U2[4]=[1,0,0];  V2[4]=[0,1,0];  N2[4]=[0,0,1];
U2[5]=[1,0,0];  V2[5]=[0,-1,0]; N2[5]=[0,0,-1];

function rotX(a){const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0,c,-s,0,s,c];}
function rotY(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,s,0,1,0,-s,0,c];}
function rotZ(a){const c=Math.cos(a),s=Math.sin(a);return [c,-s,0,s,c,0,0,0,1];}
function mul3(a,b){
  const r=[0,0,0,0,0,0,0,0,0];
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)
    r[i*3+j]=a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j];
  return r;
}

function tri(ax,ay,az,bx,by,bz,cx2,cy2,cz2,col){
  let minX=Math.max(0,Math.floor(Math.min(ax,bx,cx2))), maxX=Math.min(W-1,Math.ceil(Math.max(ax,bx,cx2)));
  let minY=Math.max(0,Math.floor(Math.min(ay,by,cy2))), maxY=Math.min(H-1,Math.ceil(Math.max(ay,by,cy2)));
  if(minX>maxX||minY>maxY) return;
  let area=(bx-ax)*(cy2-ay)-(by-ay)*(cx2-ax);
  if(area===0) return;
  let inv=1/area, ia=1/az, ib=1/bz, ic=1/cz2;
  if(area<0){
    let t=ax;ax=bx;bx=t; t=ay;ay=by;by=t; t=az;az=bz;bz=t; t=ia;ia=ib;ib=t; inv=-inv;
  }
  for(let y=minY;y<=maxY;y++){
    const py=y+0.5, row=y*W;
    for(let x=minX;x<=maxX;x++){
      const qx=x+0.5;
      const w0=((bx-ax)*(py-ay)-(by-ay)*(qx-ax))*inv;
      const w1=((cx2-bx)*(py-by)-(cy2-by)*(qx-bx))*inv;
      const w2=((ax-cx2)*(py-cy2)-(ay-cy2)*(qx-cx2))*inv;
      if(w0<0||w1<0||w2<0) continue;
      const zq=1/(w0*ia+w1*ib+w2*ic);
      const idx=row+x;
      if(zq<zb[idx]){ zb[idx]=zq; buf[idx]=col; }
    }
  }
}

export const KESTREL_FACES = FACES;
export const KESTREL_PAL = P32;

export function createShip(canvas){
  if (!BG) buildBG();
  const ctx = canvas.getContext('2d');
  const state = { yaw: 2.1, pitch: -0.30, roll: 0.06, spin: 0.16, drag: false, lastX: 0, userYaw: 0, alive: false, raf: 0, t: 0, last: 0 };

  canvas.width = W; canvas.height = H;

  function drawShip(){
    buf.set(BG);
    zb.fill(1e9);
    const yaw = state.yaw + state.userYaw;
    const M = mul3(rotY(yaw), mul3(rotX(state.pitch), rotZ(state.roll)));
    const cx0 = W/2, cy0 = H*0.50;
    const c=[0,0,0], n=[0,0,0], u=[0,0,0], v=[0,0,0];
    const P=[[0,0,0],[0,0,0],[0,0,0],[0,0,0]];
    for(let i=0;i<FACES.length;i+=6){
      const di=FACES[i+3];
      const c0=FACES[i], c1=FACES[i+1], c2=FACES[i+2];
      c[0]=M[0]*c0+M[1]*c1+M[2]*c2;
      c[1]=M[3]*c0+M[4]*c1+M[5]*c2;
      c[2]=M[6]*c0+M[7]*c1+M[8]*c2;
      const nn=N2[di];
      n[0]=M[0]*nn[0]+M[1]*nn[1]+M[2]*nn[2];
      n[1]=M[3]*nn[0]+M[4]*nn[1]+M[5]*nn[2];
      n[2]=M[6]*nn[0]+M[7]*nn[1]+M[8]*nn[2];
      if(n[0]*(0-c[0])+n[1]*(0-c[1])+n[2]*(-CAMZ-c[2])<=0) continue;
      const uu=U2[di], vv=V2[di];
      u[0]=M[0]*uu[0]+M[1]*uu[1]+M[2]*uu[2];
      u[1]=M[3]*uu[0]+M[4]*uu[1]+M[5]*uu[2];
      u[2]=M[6]*uu[0]+M[7]*uu[1]+M[8]*uu[2];
      v[0]=M[0]*vv[0]+M[1]*vv[1]+M[2]*vv[2];
      v[1]=M[3]*vv[0]+M[4]*vv[1]+M[5]*vv[2];
      v[2]=M[6]*vv[0]+M[7]*vv[1]+M[8]*vv[2];
      for(let q=0;q<4;q++){
        const su=(q===0||q===3)?-0.5:0.5, sv=(q<2)?-0.5:0.5;
        const wx=c[0]+n[0]*0.5+u[0]*su+v[0]*sv;
        const wy=c[1]+n[1]*0.5+u[1]*su+v[1]*sv;
        const wz=c[2]+n[2]*0.5+u[2]*su+v[2]*sv;
        const zc=wz+CAMZ; const sc=FOCAL/zc;
        P[q][0]=cx0+wx*sc; P[q][1]=cy0-wy*sc; P[q][2]=zc;
      }
      const col=P32[FACES[i+4]][FACES[i+5]];
      tri(P[0][0],P[0][1],P[0][2],P[1][0],P[1][1],P[1][2],P[2][0],P[2][1],P[2][2],col);
      tri(P[0][0],P[0][1],P[0][2],P[2][0],P[2][1],P[2][2],P[3][0],P[3][1],P[3][2],col);
    }
  }

  function frame(ts){
    if (!state.alive) return;
    const dt = Math.min(0.05, (ts-state.last)/1000 || 0.016); state.last = ts;
    state.t += dt;
    if (!state.drag) state.yaw += dt*state.spin;
    drawShip();
    OUT.set(buf);
    CX.putImageData(IMG,0,0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(CV, 0, 0, canvas.width, canvas.height);
    state.raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', (e)=>{ state.drag = true; state.lastX = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointerup', ()=>{ state.drag = false; });
  canvas.addEventListener('pointermove', (e)=>{
    if (!state.drag) return;
    state.userYaw += (e.clientX - state.lastX) * 0.01;
    state.lastX = e.clientX;
  });

  return {
    start(){ if(state.alive) return; state.alive = true; state.last = performance.now(); state.raf = requestAnimationFrame(frame); },
    stop(){ state.alive = false; cancelAnimationFrame(state.raf); },
    setSpin(v){ state.spin = v; },
  };
}
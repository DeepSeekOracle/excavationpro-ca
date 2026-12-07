/* 5x7 pixel type for the wordmark. Rendered at 1x into an offscreen strip, then blitted at an
   integer scale so the letters stay exact at any panel width. */

const G = {
 A:['.###.','#...#','#...#','#####','#...#','#...#','#...#'],
 B:['####.','#...#','#...#','####.','#...#','#...#','####.'],
 C:['.####','#....','#....','#....','#....','#....','.####'],
 D:['####.','#...#','#...#','#...#','#...#','#...#','####.'],
 E:['#####','#....','#....','####.','#....','#....','#####'],
 F:['#####','#....','#....','####.','#....','#....','#....'],
 G:['.####','#....','#....','#..##','#...#','#...#','.####'],
 H:['#...#','#...#','#...#','#####','#...#','#...#','#...#'],
 I:['#####','..#..','..#..','..#..','..#..','..#..','#####'],
 J:['..###','...#.','...#.','...#.','...#.','#..#.','.##..'],
 K:['#...#','#..#.','#.#..','##...','#.#..','#..#.','#...#'],
 L:['#....','#....','#....','#....','#....','#....','#####'],
 M:['#...#','##.##','#.#.#','#...#','#...#','#...#','#...#'],
 N:['#...#','##..#','#.#.#','#..##','#...#','#...#','#...#'],
 O:['.###.','#...#','#...#','#...#','#...#','#...#','.###.'],
 P:['####.','#...#','#...#','####.','#....','#....','#....'],
 Q:['.###.','#...#','#...#','#...#','#.#.#','#..#.','.##.#'],
 R:['####.','#...#','#...#','####.','#.#..','#..#.','#...#'],
 S:['.####','#....','#....','.###.','....#','....#','####.'],
 T:['#####','..#..','..#..','..#..','..#..','..#..','..#..'],
 U:['#...#','#...#','#...#','#...#','#...#','#...#','.###.'],
 V:['#...#','#...#','#...#','#...#','#...#','.#.#.','..#..'],
 W:['#...#','#...#','#...#','#.#.#','#.#.#','##.##','#...#'],
 X:['#...#','#...#','.#.#.','..#..','.#.#.','#...#','#...#'],
 Y:['#...#','#...#','.#.#.','..#..','..#..','..#..','..#..'],
 Z:['#####','....#','...#.','..#..','.#...','#....','#####'],
 '0':['.###.','#...#','#..##','#.#.#','##..#','#...#','.###.'],
 '1':['..#..','.##..','..#..','..#..','..#..','..#..','.###.'],
 '2':['.###.','#...#','....#','..##.','.#...','#....','#####'],
 '3':['####.','....#','....#','.###.','....#','....#','####.'],
 '4':['...#.','..##.','.#.#.','#..#.','#####','...#.','...#.'],
 '5':['#####','#....','####.','....#','....#','#...#','.###.'],
 '6':['.###.','#....','#....','####.','#...#','#...#','.###.'],
 '7':['#####','....#','...#.','..#..','.#...','.#...','.#...'],
 '8':['.###.','#...#','#...#','.###.','#...#','#...#','.###.'],
 '9':['.###.','#...#','#...#','.####','....#','....#','.###.'],
 ' ' :['.....','.....','.....','.....','.....','.....','.....'],
 '-':['.....','.....','.....','#####','.....','.....','.....'],
 '.':['.....','.....','.....','.....','.....','.....','..#..'],
 ',':['.....','.....','.....','.....','.....','..#..','.#...'],
 '/':['....#','...#.','...#.','..#..','.#...','.#...','#....'],
 ':':['.....','..#..','.....','.....','..#..','.....','.....'],
 '+':['.....','..#..','..#..','#####','..#..','..#..','.....'],
 '%':['##..#','##.#.','..#..','..#..','.#.##','#..##','.....'],
 '!':['..#..','..#..','..#..','..#..','..#..','.....','..#..'],
 '[':['.###.','.#...','.#...','.#...','.#...','.#...','.###.'],
 ']':['.###.','...#.','...#.','...#.','...#.','...#.','.###.'],
 '(' :['...#.','..#..','.#...','.#...','.#...','..#..','...#.'],
 ')' :['.#...','..#..','...#.','...#.','...#.','..#..','.#...'],
 '*' :['.....','#.#.#','.#.#.','#####','.#.#.','#.#.#','.....'],
 '>' :['.#...','..#..','...#.','....#','...#.','..#..','.#...'],
 '<' :['...#.','..#..','.#...','#....','.#...','..#..','...#.'],
 '=' :['.....','.....','#####','.....','#####','.....','.....'],
 '·' :['.....','.....','..#..','..#..','.....','.....','.....'],
 '°' :['.#...','#.#..','.#...','.....','.....','.....','.....'],
 '&' :['.##..','#..#.','.##..','#..#.','#..#.','#..#.','.##.#'],
};

function strip(text, color, alpha){
  const w = text.length*6 - 1, h = 8;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (alpha != null) g.globalAlpha = alpha;
  g.fillStyle = color;
  for (let i=0;i<text.length;i++){
    const gl = G[text[i].toUpperCase()] || G[' '];
    for (let y=0;y<7;y++){
      for (let x=0;x<5;x++){
        if (gl[y][x] === '#') g.fillRect(i*6+x, y, 1, 1);
      }
    }
  }
  return c;
}

export function drawWordmark(canvas, text, opts){
  const o = opts || {};
  const color = o.color || '#EDF4FB';
  const maxW = o.maxWidth || canvas.parentElement.clientWidth || 480;
  const base = strip(text, color);
  const shadow = strip(text, '#05070B');
  const scale = Math.max(2, Math.floor(maxW / base.width));
  const pad = 2*scale;
  canvas.width = base.width*scale + pad*2;
  canvas.height = 8*scale + pad*2;
  canvas.style.width = (base.width*scale + pad*2) + 'px';
  canvas.style.maxWidth = '100%';
  const g = canvas.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.clearRect(0,0,canvas.width,canvas.height);
  g.drawImage(shadow, pad + scale, pad + scale, base.width*scale, 8*scale);
  g.drawImage(base, pad, pad, base.width*scale, 8*scale);
  return { canvas, scale, pad, base, width: base.width*scale, maxW };
}

/* Rare, brief RGB split on the wordmark. 90 ms, every 6-11 s. */
export function glitchWordmark(canvas, state){
  if (!state) return;
  const g = canvas.getContext('2d');
  const { scale, pad, base } = state;
  const cyan = strip('GLITCHWING', '#2E6FA8', 0.55);
  const red  = strip('GLITCHWING', '#B3352F', 0.55);
  const d = 2*scale;
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.drawImage(cyan, pad - d, pad, base.width*scale, 8*scale);
  g.drawImage(red,  pad + d, pad + scale*0, base.width*scale, 8*scale);
  g.restore();
  setTimeout(function(){
    const gg = canvas.getContext('2d');
    gg.imageSmoothingEnabled = false;
    gg.clearRect(0,0,canvas.width,canvas.height);
    const sh = strip('GLITCHWING','#05070B');
    gg.drawImage(sh, pad + scale, pad + scale, base.width*scale, 8*scale);
    gg.drawImage(base, pad, pad, base.width*scale, 8*scale);
  }, 90);
}

/* tiny text for the HUD: 5x7 glyphs, integer scale, no antialiasing */
export function drawPixelText(g, text, x, y, scale, color, shadowColor){
  const s = scale || 1;
  const rx0 = Math.round(x), ry0 = Math.round(y);
  const str = String(text == null ? '' : text);
  if (shadowColor){
    g.fillStyle = shadowColor;
    for (let i=0;i<str.length;i++){
      const gl = G[str[i].toUpperCase()] || G[' '];
      for (let ry=0;ry<7;ry++){
        for (let rx=0;rx<5;rx++){
          if (gl[ry][rx] === '#') g.fillRect(rx0 + i*6*s + rx*s + s, ry0 + ry*s + s, s, s);
        }
      }
    }
  }
  g.fillStyle = color;
  for (let i=0;i<str.length;i++){
    const gl = G[str[i].toUpperCase()] || G[' '];
    for (let ry=0;ry<7;ry++){
      for (let rx=0;rx<5;rx++){
        if (gl[ry][rx] === '#') g.fillRect(rx0 + i*6*s + rx*s, ry0 + ry*s, s, s);
      }
    }
  }
}
export function textWidth(text, scale){
  const str = String(text == null ? '' : text);
  if (!str.length) return 0;
  return str.length*6*(scale||1) - (scale||1);
}

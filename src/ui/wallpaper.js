'use strict';
/* Wallpapers painted in the chosen colour. */
const WALLS = {
  dunes: ['Dunes', (g, W, H, c) => {
    sky(g, W, H, [mix(c, '#ffffff', .82), mix(c, '#ffd9b8', .55), mix(c, '#ffffff', .25)]);
    for (let i = 0; i < 6; i++) {
      const y = H * (.42 + i * .1), a = H * (.09 - i * .008), p = i * 1.9;
      const f = g.createLinearGradient(0, y - a, W * .3, H);
      f.addColorStop(0, mix(c, '#ffffff', .5 - i * .1));
      f.addColorStop(1, mix(c, '#3a0a2c', .08 + i * .12));
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, y + Math.sin(x / W * 4.2 + p) * a + Math.sin(x / W * 9 + p * 2) * a * .22);
      g.lineTo(W, H);
      g.fill();
    }
  }],
  sunset: ['Sunset sea', (g, W, H, c) => {
    sky(g, W, H * .62, [mix(c, '#5e7bd6', .7), mix(c, '#ffc9a3', .6), mix(c, '#ff9d4d', .55)]);
    const sx = W * .5, sy = H * .6, glow = g.createRadialGradient(sx, sy, 0, sx, sy, W * .45);
    glow.addColorStop(0, 'rgba(255,246,214,.95)');
    glow.addColorStop(.12, 'rgba(255,226,170,.6)');
    glow.addColorStop(1, 'rgba(255,200,150,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H * .62);
    const sea = g.createLinearGradient(0, H * .62, 0, H);
    sea.addColorStop(0, mix(c, '#ffb98a', .5));
    sea.addColorStop(1, mix(c, '#141a45', .72));
    g.fillStyle = sea;
    g.fillRect(0, H * .62, W, H);
    let r = 7;
    const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) {
      const t = rnd() ** 1.6, y = H * (.625 + t * .37), w = W * (.012 + t * .07) * (.4 + rnd()), x = sx + (rnd() - .5) * W * (.12 + t * .9);
      g.fillStyle = `rgba(255,${215 + rnd() * 35 | 0},${190 + rnd() * 40 | 0},${.45 - t * .34})`;
      g.beginPath();
      g.ellipse(x, y, w, H * (.0012 + t * .003), 0, 0, 7);
      g.fill();
    }
  }],
  bubbles: ['Bubbles', (g, W, H, c) => {
    sky(g, W, H, [mix(c, '#ffffff', .72), mix(c, '#ffffff', .35), mix(c, '#7a2bd6', .3)]);
    for (const [x, y, s] of [[.14, .26, .13], [.82, .2, .2], [.62, .74, .27], [.24, .82, .19], [.44, .34, .08], [.93, .66, .09], [.05, .58, .06], [.55, .1, .05]]) {
      const X = x * W, Y = y * H, R = s * H, f = g.createRadialGradient(X - R * .35, Y - R * .4, R * .05, X, Y, R);
      f.addColorStop(0, mix(c, '#ffffff', .93));
      f.addColorStop(.45, mix(c, '#ffffff', .35));
      f.addColorStop(1, mix(c, '#4a0d5e', .28));
      g.fillStyle = f;
      g.beginPath();
      g.arc(X, Y, R, 0, 7);
      g.fill();
    }
  }],
  smooth: ['Smooth', (g, W, H, c) => {
    sky(g, W, H, [mix(c, '#ffffff', .6), c, mix(c, '#2a0a3a', .35)]);
    for (const [x, y, col, a] of [[.1, .1, '#ffffff', .7], [.95, .35, mix(c, '#ffb36b', .7), .8], [.3, 1, mix(c, '#6a4bff', .6), .7]]) {
      const f = g.createRadialGradient(x * W, y * H, 0, x * W, y * H, W * .55);
      f.addColorStop(0, fade(col, a * 100));
      f.addColorStop(1, fade(col, 0));
      g.fillStyle = f;
      g.fillRect(0, 0, W, H);
    }
  }],
};
function sky(g, W, H, stops) {
  const f = g.createLinearGradient(0, 0, 0, H);
  stops.forEach((s, i) => f.addColorStop(i / (stops.length - 1), s));
  g.fillStyle = f;
  g.fillRect(0, 0, W, H);
}
function paintWall(canvas, style, color, W, H) {
  canvas.width = W;
  canvas.height = H;
  WALLS[style][1](canvas.getContext('2d'), W, H, color);
}

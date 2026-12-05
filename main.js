// Kronos landing page: the horizon of light under the lockup, drawn by one small WebGL shader.
// Without WebGL2 this file does nothing and a plain CSS arc stands in.
(() => {
  'use strict';
  const root = document.documentElement, btn = document.querySelector('.btn'), cv = document.getElementById('scene');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const ptr = { x: 0, on: 0 };
  if (fine && !reduce) {
    addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.on = 1; }, { passive: true });
    root.addEventListener('pointerleave', () => { ptr.on = 0; });
  }

  // The button is not a link, so the browser shows no address in its corner on hover; it opens Discord itself.
  btn.addEventListener('click', () => open(btn.dataset.href, '_blank', 'noopener'));

  const gl = cv.getContext('webgl2', { alpha: false, antialias: false });
  const fallback = () => root.classList.remove('gl');
  if (!gl) return fallback();

  /* ---------- shader ---------- */
  const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;

  // The horizon is the top of one very large circle. Light sits on its edge: a white-hot line, a
  // tight glow, then two wider ones. Left of the page's centre it is the logo's violet, right of it
  // the logo's white, and it is brightest where the two meet, under the logo.
  const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;               // canvas size, device px
uniform vec3 uArc;               // the circle: centre x, top y and radius, css px
uniform vec4 uRipple[4];         // the last clicks: x, y in css px, seconds since, and a random number of its own
uniform float uDpr, uScale, uTime, uOn, uHot, uBoost;
out vec4 o;

const vec3 GROUND = vec3(.0314, .0275, .0392);   // #08070a
const vec3 VIOLET = vec3(.46, .19, 1.), SILVER = vec3(.68, .62, .92);

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

void main() {
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;            // css px from the top left
  float d = (length(px - vec2(uArc.x, uArc.y + uArc.z)) - uArc.z) / uScale;  // height above the edge (negative: under it)
  float x = (px.x - uArc.x) * uDpr / uRes.x;                                 // -.5 to .5 across the page
  float mid = (px.x - uArc.x) / (uScale * 1440.) - uHot;                     // from the bright meeting point, in widths of a desktop page
  float up = max(d, 0.), under = max(-d, 0.);

  float reach = exp(-pow(x / mix(.02, .33, uOn), 2.));                       // widest when fully risen; gone before the page's edges
  float hot = exp(-mid * mid / .0056);                                       // the bright meeting point
  float lift = uOn * (1. + .25 * uBoost) * (1. + .04 * sin(uTime * .6));     // it breathes, barely
  float line = exp(-abs(d) / .8) * (1.1 + 2.2 * hot);
  // the meeting point lifts the light close to the edge, and the wide glow hardly at all: a flare, not a pillar
  float side = smoothstep(-.1, .1, mid + uHot);                              // 0 on the violet half, 1 on the white half
  float glow = (exp(-up / 9.) * .85 * (1. + 1.5 * hot) + exp(-up / 44.) * .36 * (1. + .9 * hot) + exp(-up / 190.) * mix(.14, .07, side) * (1. + .25 * hot)) * exp(-under / 3.5);
  float wrap = exp(-under / 70.) * .045 * step(d, 0.);                       // a breath of light over the edge, onto the dark side

  vec3 tint = mix(VIOLET, SILVER, side);
  vec3 light = (tint * (glow + wrap) + vec3(line)) * reach * lift;

  // A click lands like a drop on still water: a glint where it hits opens into one ring. The ring
  // is not quite a circle and its line is a little heavier on one side; the click's random number
  // decides how, and how wide it opens, so no two are alike. It settles toward round as it slows.
  // The dots of the grid around it catch the light for a moment.
  float ring = 0., near = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 c = uRipple[i];
    float k = c.z / mix(.8, 1.05, fract(c.w * 5.3));                         // its age, as a share of its life
    if (k < 0. || k > 1.) continue;
    vec2 v = (px - c.xy) / uScale;
    float dist = length(v), ang = atan(v.y, v.x), turn = c.w * 6.283, fade = (1. - k) * (1. - k);
    // two slow waves run around the ring, each click weighing and turning them its own way
    float wobble = sin(ang * 2. + turn + k * 2.) * mix(.3, .7, fract(c.w * 3.7))
                 + sin(ang * 3. - turn * 1.7 - k * 3.) * mix(.1, .4, fract(c.w * 9.1));
    float size = mix(58., 88., fract(c.w * 7.3)) * k * (2. - k);             // it opens fast and slows
    float r = dist - size * (1. + wobble * mix(.075, .02, k));
    ring += exp(-abs(r) / (1.15 + .45 * sin(ang + turn * 3.1))) * fade;      // the line: .7px on one side, 1.6px on the other
    ring += exp(-dist * dist / 40.) * (1. - smoothstep(0., .22, k)) * 1.4;  // the glint of the hit
    near += exp(-r * r / 1800.) * fade;
  }
  light += (tint * .3 + .12) * ring;

  vec3 col = GROUND + 1. - exp(-light * 1.5);                                // bright, and white-hot at the top end instead of clipping

  // The banner's dot grid, above the horizon only: faint by itself, brighter where the light reaches it.
  vec2 g = (px - uArc.xy) / 28.;
  float dotAt = smoothstep(1.4, .6, length((g - floor(g) - .5) * 28.)) * smoothstep(3., 16., d);
  col += dotAt * (.03 + .2 * dot(light, vec3(.33))) * (1. - smoothstep(.2, .5, abs(x))) * uOn;
  col += dotAt * near * .5 * mix(tint, vec3(1.), .35);

  // Fine grain over everything, a little stronger in the light: texture, and no banding in the slow gradients.
  col += (hash(gl_FragCoord.xy) - .5) * (.028 + .09 * dot(col - GROUND, vec3(.33)));
  o = vec4(col, 1.);
}`;

  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  let U;
  try {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over the screen
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = Object.fromEntries(['uRes', 'uArc', 'uRipple', 'uDpr', 'uScale', 'uTime', 'uOn', 'uHot', 'uBoost'].map(n => [n, gl.getUniformLocation(prog, n)]));
  } catch (err) { console.error(err); return fallback(); }
  cv.addEventListener('webglcontextlost', fallback);

  /* ---------- size ---------- */
  let dpr = 1, scale = 1;
  const arc = new Float32Array(3);
  const size = () => {
    const w = innerWidth, h = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    gl.viewport(0, 0, cv.width, cv.height);
    scale = Math.min(1.5, Math.max(.6, Math.min(w, h) / 900));               // the glow's widths are tuned on a 900px screen
    // The horizon's top stays clear of the button, and low on the screen when there is room.
    arc.set([w / 2, Math.max(btn.offsetTop + btn.offsetHeight + h * .09, h * .8), Math.max(w * .9, h * .5)]);
  };

  /* ---------- frame ---------- */
  const s = { hot: 0, boost: 0 };                     // smoothed pointer values
  const ripple = new Float32Array(16).fill(99);       // x, y, age and random number of the last four clicks; 99 seconds: long over
  const draw = (t, on) => {
    gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform3fv(U.uArc, arc); gl.uniform4fv(U.uRipple, ripple);
    gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uScale, scale); gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uOn, on); gl.uniform1f(U.uHot, s.hot); gl.uniform1f(U.uBoost, s.boost);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  size();
  if (reduce) {                                       // a still picture of the light
    const still = () => { size(); draw(0, 1); };
    still(); addEventListener('resize', still); document.fonts.ready.then(still);
    return;
  }

  const born = [0, 0, 0, 0].fill(-1e9);               // when each of the last four clicks landed, ms
  let next = 0;
  addEventListener('pointerdown', e => {
    if (e.button) return;                             // left button, finger or pen
    if (e.target.closest('.btn')) { s.boost = 2.6; return; }   // the button answers a press itself, and the horizon surges with it
    ripple.set([e.clientX, e.clientY, 0, Math.random()], next * 4); born[next] = e.timeStamp;
    next = (next + 1) % 4;
  }, { passive: true });

  let t0 = 0, last = 0, raf = 0;
  const frame = now => {
    raf = requestAnimationFrame(frame);
    t0 ||= now;
    const t = (now - t0) / 1000, ease = 1 - Math.exp(-Math.min(.05, (now - (last || now)) / 1000) * 4);
    last = now;
    // The bright point drifts a little by itself, and leans toward the pointer.
    const lean = ptr.on ? Math.max(-.16, Math.min(.16, (ptr.x / innerWidth - .5) * .5)) : Math.sin(t * .23) * .035;
    s.hot += (lean - s.hot) * ease;
    // the light lifts when the button is about to be used, and stays surged while it is held down
    s.boost += ((btn.matches(':active') ? 2.6 : btn.matches(':hover, :focus-visible') ? 1 : 0) - s.boost) * ease;
    for (let i = 0; i < 4; i++) ripple[i * 4 + 2] = (now - born[i]) / 1000;
    const x = Math.min(1, Math.max(0, (t - .7) / 1.8));
    draw(t, 1 - Math.pow(1 - x, 3));                  // the horizon rises once the lockup is in
  };
  addEventListener('resize', size);
  document.fonts.ready.then(size);                    // the layout settles with the font
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); last = 0; if (!document.hidden) raf = requestAnimationFrame(frame); });
  raf = requestAnimationFrame(frame);
})();

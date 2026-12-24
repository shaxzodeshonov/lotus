import { BUD_TIP } from './petals'
import { BASE, LEAVES, PETIOLE, POD, RIBBON, STEM } from './layout'

const f = (n: number) => n.toFixed(5)

/** Parametric surfaces: every part of the flower is P(s, l), with s across and l along, in world units. */
const surfaces = (petals: number) => /* glsl */ `
#define PETALS ${petals}
uniform vec4 uPA[PETALS]; // azimuth, length, half width, seed
uniform vec4 uPB[PETALS]; // closed base, closed tip, open base, open tip (angles from vertical)
uniform vec4 uPC[PETALS]; // r0, y0, cup closed, cup open
uniform float uCurl[PETALS];
uniform float uLayer[PETALS];
uniform float uBloom[PETALS];
uniform float uTime, uSway;
uniform float uCenter; // bloom of the innermost layer, moves the stamens

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

float petalProfile(float v) {
  v = clamp(v, 0., 1.);
  return (0.3 + 0.7 * smoothstep(0., 0.52, v)) * (1. - v * v * v * v) / 0.93;
}

vec3 petal(int id, float s, float l) {
  vec4 A = uPA[id], B = uPB[id], C = uPC[id];
  float b = uBloom[id];
  float v = l / A.y;
  float a0 = mix(B.x, B.z, b);
  float k = mix(B.y, B.w, b) - a0;
  float a = a0 + k * v;
  // Cross-section: an arc, so the petal is cupped like a spoon.
  float cup = mix(C.z, C.w, b);
  float R = A.z / cup * (0.4 + 0.6 * petalProfile(v));
  float u = s / A.z;
  float lift = R * (1. - cos(s / R));
  lift += 0.02 * b * u * u * sin(v * 8. + A.w * 40. + u * 2.5); // soft ripple at the edges
  lift -= 0.012 * exp(-abs(s) * 28.) * smoothstep(0., .2, v);    // crease along the midrib
  lift -= uCurl[id] * b * pow(max(v, 0.), 5.);                   // tip reflex
  lift -= ${f(BUD_TIP)} * A.y * (1. - b) * pow(max(v, 0.), 7.);  // closed tips meet in a point
  lift -= .026 * (uLayer[id] + 1.) * u * (1. - b) * smoothstep(0., .25, v) * (1. - pow(max(v, 0.), 6.)); // in the bud, each petal tucks under the next
  float r = C.x + A.y * (cos(a0) - cos(a)) / k - cos(a) * lift;
  float y = C.y + A.y * (sin(a) - sin(a0)) / k + sin(a) * lift;
  float t = R * sin(s / R);
  float sa = sin(A.x), ca = cos(A.x);
  return vec3(sa * r + ca * t, y, ca * r - sa * t);
}

vec3 stemCurve(float l) {
  float q = 1. - l / ${f(STEM.length)};
  return vec3(0.30 * sin(q * 2.7), 0.08 - q * ${f(STEM.length)}, 0.10 * sin(q * 2.2));
}

vec3 leafCenter(int id) { return id == 0 ? vec3(-1.42, -3.05, .35) : vec3(1.5, -4.05, .55); }

vec3 petioleCurve(int id, float l) {
  float q = clamp(l / ${f(PETIOLE.length)}, 0., 1.);
  vec3 p0 = stemCurve(0.) + (id == 0 ? vec3(-.08, 0., .05) : vec3(.08, 0., .05));
  vec3 p2 = leafCenter(id);
  vec3 p1 = vec3(mix(p0.x, p2.x, .75), p2.y - .7, p2.z * .6);
  return mix(mix(p0, p1, q), mix(p1, p2, q), q);
}

vec3 tubeCurve(int id, float l) { return id == 0 ? stemCurve(l) : petioleCurve(id - 1, l); }

vec3 tube(int id, float s, float l, float ref) {
  vec3 c = tubeCurve(id, l);
  vec3 T = normalize(tubeCurve(id, l + .02) - tubeCurve(id, l - .02));
  vec3 X = normalize(cross(T, vec3(0., 0., 1.)));
  vec3 Z = cross(X, T);
  float r = ref;
  if (id == 0) r += 0.12 * smoothstep(${f(STEM.length - 0.45)}, ${f(STEM.length)}, l);
  float a = s / ref;
  return c + r * (sin(a) * X + cos(a) * Z);
}

vec3 leaf(int id, float s, float r, float ref) {
  float R = id == 0 ? ${f(LEAVES[0].radius)} : ${f(LEAVES[1].radius)};
  float a = s / ref, q = r / R;
  float y = .16 * q * q + .055 * sin(a * 5. + float(id) * 2.) * q * q * q + .03 * sin(a * 9. + 1.) * q * q * q * q;
  vec3 p = vec3(sin(a) * r, y, -cos(a) * r);
  float tx = id == 0 ? .62 : .72, tz = id == 0 ? .2 : -.22; // tipped toward the viewer and outward
  p = vec3(p.x, p.y * cos(tx) - p.z * sin(tx), p.y * sin(tx) + p.z * cos(tx));
  p = vec3(p.x * cos(tz) - p.y * sin(tz), p.x * sin(tz) + p.y * cos(tz), p.z);
  return leafCenter(id) + p;
}

vec3 stamen(float id, float s, float l, float az) {
  float h = hash(id), g = hash(id + 7.3);
  float a0 = mix(.05, .75 + .5 * h, uCenter);
  float k = -mix(.1, .75 + .6 * g, uCenter);
  float a = a0 + k * l / .5;
  float r = .16 + .06 * g + .5 * (cos(a0) - cos(a)) / k;
  float y = ${f(POD.y0)} + .02 + .5 * (sin(a) - sin(a0)) / k;
  return vec3(sin(az) * r + cos(az) * s, y, cos(az) * r - sin(az) * s);
}

/** Log spiral, so equal steps along it are equal distances and letters keep their width. */
vec3 ribbon(float u, float h) {
  const float K = ${f((RIBBON.r1 - RIBBON.r0) / RIBBON.length)};
  float r = max(${f(RIBBON.r0)} + K * u, .1);
  float a = log(r / ${f(RIBBON.r0)}) / K;
  float y = mix(${f(RIBBON.y0)}, ${f(RIBBON.y1)}, u / ${f(RIBBON.length)}) + .1 * sin(a * 1.5 + uTime * .8);
  r -= .7 * h; // leaning back, to be read from above as well as from the side
  return vec3(sin(a) * r, y + .72 * h, cos(a) * r);
}

vec3 swayAt(float y) {
  float k = uSway * pow(max(y + 5.6, 0.) / 5.6, 2.);
  return k * vec3(.055 * sin(uTime * .55) + .02 * sin(uTime * 1.13 + 1.), 0., .035 * sin(uTime * .43 + 2.));
}

vec3 surf(int kind, float id, float s, float l, float ref) {
  if (kind == 0) return petal(int(id), s, l);
  if (kind == 1) {
    float r = mix(${f(POD.rBottom)}, ${f(POD.rTop)}, pow(max(l, 0.) / ${f(POD.height)}, .8));
    return vec3(sin(s / ref) * r, ${f(POD.y0)} + l, cos(s / ref) * r);
  }
  if (kind == 2) {
    float q = l / ${f(POD.rTop)};
    return vec3(sin(s / ref) * l, ${f(POD.y0 + POD.height)} + .022 * (1. - q * q), -cos(s / ref) * l);
  }
  if (kind == 3) {
    float r = sqrt(s * s + l * l);
    float c = r < .06 ? 0. : (r < .17 ? .115 : .235);
    float d = (r - c) / .036; // distance across the seed, close enough for a dome
    return vec3(s, ${f(POD.y0 + POD.height)} + .045 - .012 * d * d, -l);
  }
  if (kind == 4) return stamen(id, s, l, ref);
  if (kind == 5) return tube(int(id), s, l, ref);
  if (kind == 7) return ribbon(s, l);
  return leaf(int(id), s, l, ref);
}
`

export const vertexShader = (petals: number) => /* glsl */ `
precision highp float;
attribute vec4 aA; // kind, id, s, l
attribute vec4 aB; // width, height, rotation, reference
attribute vec4 aUV;
attribute vec4 aC; // arrival, baseline shift, seed, brightness
uniform float uOnly;
uniform float uPulse; // where the pulse of light is: 0..1 up the stem, 1..2 out along the petals
uniform float uBulge; // half of one segment, as a fraction of the phrase
uniform float uPixels[${petals}]; // pixels per world unit at each petal
uniform float uUp[${petals}]; // how far each petal points up on screen
varying vec2 vUv;
varying vec4 vRect;
varying vec3 vNormalW;
varying vec3 vPos;
varying vec4 vInfo; // kind, 0..1 along the part, across, brightness
varying float vLand;
varying float vFade;
varying float vLayer;
varying float vPulse;
${surfaces(petals)}

vec3 at(vec2 p) { return surf(int(aA.x + .5), aA.y, p.x, p.y, aB.w); }

void main() {
  // Turn each phrase upright for the viewer: petals pointing at the camera would read upside
  // down. Phrases switch one by one, so the change is not noticeable while orbiting.
  bool flip = int(aA.x + .5) == 0 && uUp[int(aA.y)] < (hash(aC.z * 71.3) - .5) * .5;
  vUv = flip ? 1. - uv : uv;
  vRect = aUV;
  int kind = int(aA.x + .5);

  // Flight progress. Not launched yet: collapse the quad.
  float e = clamp(1. + (uTime - aC.x) / min(aC.x, 1.15 + .75 * hash(aC.z * 11.9)), 0., 1.);
  if (e <= 0. || (uOnly >= 0. && (kind != 0 || aA.y != uOnly))) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }

  float along = kind == 0 ? aA.w / uPA[int(aA.y)].y
    : kind == 1 ? aA.w / ${f(POD.height)}
    : kind == 2 ? aA.w / ${f(POD.rTop)}
    : kind == 4 ? position.x + .5
    : kind == 5 ? (aA.y < .5 ? aA.w / ${f(STEM.length)} : .35 * aA.w / ${f(PETIOLE.length)})
    : kind == 6 ? aA.w / (aA.y < .5 ? ${f(LEAVES[0].radius)} : ${f(LEAVES[1].radius)}) : .5;

  // Each word lights up and lifts off the surface as the pulse passes it, not quite in step.
  float where = kind == 0 ? 1. + along : kind == 5 ? along : kind == 6 ? .35 + .45 * along : 1.05;
  float gap = (where + (hash(aC.z * 23.7) - .5) * .14 - uPulse) / .13;
  vPulse = kind == 7 ? 0. : exp(-gap * gap);

  vec2 o = aA.zw;
  float ribbonScale = 1.;
  if (kind == 7) {
    o.x = mod(o.x + uTime * ${f(RIBBON.speed)}, aB.w);
    if (o.x > ${f(RIBBON.length)}) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    // Grow out of the dark at the stem, shrink at the outer end and right in front of the lens.
    ribbonScale = smoothstep(0., 4., o.x) * smoothstep(${f(RIBBON.length)}, ${f(RIBBON.length - 3)}, o.x)
      * smoothstep(.5, 1.6, distance(at(o), cameraPosition));
  }

  // Lay the corner on the surface. Radial parts measure s at the reference radius.
  float c = cos(aB.z), sn = sin(aB.z);
  vec2 q = position.xy * aB.xy * ribbonScale;
  if (kind == 0 && aB.w > 0.) {
    // Too small to read: stretch the row's phrases to touch, so lines close into a surface.
    float far = 1. - smoothstep(6., 11., aB.w * uPixels[int(aA.y)]);
    q *= mix(vec2(1.), vec2(1. + .2 * aB.w / aB.x, max(1., .92 * aB.w / aB.y)), far);
  }
  if (flip) q.y -= 2. * aC.y; // keep the baseline level after turning the phrase over
  vec2 d = vec2(c * q.x - sn * q.y, sn * q.x + c * q.y);
  if (kind == 6) d.x *= aB.w / max(aA.w + d.y, .02);
  vec2 p = o + d;
  vec3 P = at(p);
  const float E = .004;
  vec3 N = normalize(cross(at(p + vec2(E, 0.)) - P, at(p + vec2(0., E)) - P));

  // A strip is a polygon around the stem. Push its corners out so the flat parts touch the
  // surface from outside; otherwise the middle of long phrases sinks behind the occluder.
  if (kind == 5) P += N * aB.w * (1. / cos(min(aB.x / aB.w * uBulge, .6)) - 1.);

  // Lift toward the viewer's side, or the surface behind would swallow the word.
  P += N * clamp(dot(N, normalize(cameraPosition - P)) * 3., -1., 1.) * vPulse * (kind == 5 ? .006 : .014);

  P += swayAt(P.y); // growing with height above the root

  if (e < 1.) {
    float h1 = hash(aC.z * 91.7), h2 = hash(aC.z * 37.3 + 2.), h3 = hash(aC.z * 53.9 + 5.);
    float dir = h1 < .5 ? -1. : 1.;
    float ease = 1. - pow(1. - e, 3.);
    vec3 target = at(o);
    vec3 from = vec3(dir * (7. + 7. * h2), (h3 - .5) * 8.5 + .1, (hash(aC.z * 17.1 + 9.) - .5) * 5. + .8);
    vec3 pos = mix(from, target, vec3(ease, smoothstep(.35, 1., ease), smoothstep(.2, 1., ease)));
    // Swirl on the way in, gone at both ends.
    vec3 w = pos * .9 + uTime * .5 + aC.z * 6.28;
    pos += (vec3(0., sin(w.x * 1.3) + .5 * sin(w.z * 2.1), cos(w.x * 1.1 + 1.) + .5 * sin(w.y * 1.9))) * .38 * ease * (1. - ease) * 2.;
    float size = mix(3.4 + 3.5 * h2 * h2, 1., ease);
    float streak = 1. + .8 * pow(1. - e, 2.);
    // In the air, words face the camera.
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    if (kind == 7) size = mix(1.6, 1., ease);
    vec3 fly = pos + right * q.x * size * streak + up * q.y * size;
    float land = smoothstep(.55, 1., e);
    P = mix(fly, P, land);
    vLand = land;
  } else vLand = 1.;
  vLayer = kind == 0 ? uLayer[int(aA.y)] : 0.;
  // Out of the dark: dim at the sides, brighter near the flower.
  vFade = e < 1. ? smoothstep(0., .4, e) * mix(mix(.36, 1., exp(-dot(P.xz, P.xz) * .22)), 1., vLand) : 1.;

  if (kind == 4) along = p.y / .5;
  float across = kind == 0 ? p.x / uPA[int(aA.y)].z : 0.;
  vInfo = vec4(aA.x, along, across, aC.w);
  vNormalW = N;
  vPos = P;
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
}
`

export const fragmentShader = /* glsl */ `
precision highp float;
uniform sampler2D uAtlas;
uniform float uAtlasSize;
uniform vec3 uKey;
varying vec2 vUv;
varying vec4 vRect;
varying vec3 vNormalW;
varying vec3 vPos;
varying vec4 vInfo;
varying float vLand;
varying float vFade;
varying float vLayer;
varying float vPulse;

const vec3 IVORY = vec3(1., .91, .80);
const vec3 PINK = vec3(.96, .33, .47);
const vec3 MAGENTA = vec3(.56, .014, .18);
const vec3 GOLD = vec3(1., .50, .085);
const vec3 JADE = vec3(.022, .205, .105);

void main() {
  // Printed on both sides: mirror the lookup on back faces so text always reads the right way.
  vec2 q = gl_FrontFacing ? vUv : vec2(1. - vUv.x, vUv.y);
  vec2 uv = mix(vRect.xy, vRect.zw, q);
  float a = texture2D(uAtlas, uv).r;

  // Close up: a crisp edge. Far away: mips average the glyphs to a thin grey,
  // so scale coverage back up and the lines close into a petal.
  vec2 dx = dFdx(uv) * uAtlasSize, dy = dFdy(uv) * uAtlasSize;
  float lod = .5 * log2(max(dot(dx, dx), dot(dy, dy)));
  float crisp = clamp((a - .5) / max(fwidth(a), .001) + .5, 0., 1.);
  float soft = clamp(a * (1. + .36 * max(lod, 0.)), 0., 1.);
  int kind = int(vInfo.x + .5);
  a = mix(crisp, soft, kind == 7 ? smoothstep(2., 4., lod) : smoothstep(-.5, 1.5, lod));
  if (a < .08) discard;

  float v = vInfo.y;
  float bright = vInfo.w;
  float side = gl_FrontFacing ? 1. : -1.;
  vec3 N = normalize(vNormalW) * side;
  vec3 V = normalize(cameraPosition - vPos);

  vec3 base;
  vec3 ao = vec3(1.);
  if (kind == 0) {
    base = mix(IVORY, PINK, smoothstep(.14, .64, v));
    base = mix(base, MAGENTA, smoothstep(.55, 1., v));
    base *= 1. - .16 * pow(.5 + .5 * cos(vInfo.z * 34.), 3.) * smoothstep(.1, .5, v); // faint veins
    // Darker inside the cup and where the next layer in covers the petal; the shade stays warm.
    float open = gl_FrontFacing ? mix(.45, 1., smoothstep(0., .5, v)) : mix(.36, 1., smoothstep(.02, .55 + .05 * vLayer, v));
    open *= 1. - .28 * (1. - vInfo.z * vInfo.z) * (gl_FrontFacing ? 0. : 1.);
    ao = pow(vec3(open), vec3(.65, 1.2, 1.05));
    base = mix(base, base * 1.25 + vec3(.10, .05, .06), bright);
  } else if (kind == 5 || kind == 6) {
    base = JADE * (kind == 5 ? mix(.02, 1.2, smoothstep(0., .34, v)) : mix(.75, 1.1, v));
    base = mix(base, base * 1.45 + vec3(.02, .045, .02), bright);
  } else {
    base = GOLD;
    if (kind == 1) base *= mix(.35, .95, v);
    if (kind == 3) base = vec3(.62, .60, .16);
    if (kind == 4) base = mix(GOLD * .7, vec3(1., .78, .35), smoothstep(.3, .9, v));
    if (kind == 2) base = mix(base * .75, vec3(1., .74, .32), bright);
  }

  float d = dot(N, uKey);
  float key = d * .5 + .5;
  float through = max(-d, 0.) * (kind == 0 ? .22 : .08); // light through the petal
  float rim = pow(1. - abs(dot(N, V)), 3.);
  vec3 lit = base * (.09 + 1.6 * key * key + .32 * key + through) * ao + mix(base, vec3(1., .75, .85), .3) * rim * .28 * ao;

  lit += (base * .8 + mix(base, vec3(1., .72, .55), .5) * .35) * vPulse;
  if (kind == 7) lit = mix(IVORY, PINK, .22) * mix(.34, .8, smoothstep(-.6, .8, dot(normalize(vPos.xz), normalize(cameraPosition.xz))));

  vec3 flying = mix(base, vec3(.95, .72, .78), .5) * .6;
  gl_FragColor = vec4(mix(flying, lit, vLand) * vFade, a);
}
`

/**
 * The gaps between letters are discarded, so on their own petals would be see-through.
 * This grid follows the same surfaces just behind the text and is painted in the background
 * colour: it adds nothing visible, it only hides what lies behind.
 */
export const occluderVertex = (petals: number) => /* glsl */ `
precision highp float;
attribute vec4 aPart; // kind, id, reference, length
uniform float uOnly, uSlim;
${surfaces(petals)}
void main() {
  int kind = int(aPart.x + .5);
  // Along the stem, most rows go to the top, where it flares.
  float l = (kind == 5 ? 1. - (1. - uv.y) * (1. - uv.y) : uv.y) * aPart.w;
  float s = (uv.x - .5) * 6.2831853 * aPart.z;
  if (kind == 0) {
    // Kept just inside the text, so the outline is drawn by letters alone.
    l = mix(uLayer[int(aPart.y)] > .5 ? -${f(BASE)} : 0., .972 * aPart.w, uv.y);
    s = (uv.x - .5) * 2. * (petalProfile(l / aPart.w) * uPA[int(aPart.y)].z - .006);
  }
  vec3 P = surf(kind, aPart.y, s, l, aPart.z);
  if (kind == 5) {
    // Stems hug the text tightly, or letters on the far side show past the edge.
    float slim = .0015 + uSlim + (aPart.y < .5 ? .007 * smoothstep(${f(STEM.length - 0.6)}, ${f(STEM.length - 0.4)}, l) : .001);
    P -= normalize(P - tubeCurve(int(aPart.y), l)) * slim;
  }
  P += swayAt(P.y);
  P += normalize(P - cameraPosition) * min(kind == 6 ? .022 : .007, (kind == 5 ? .0015 : kind == 0 ? .009 : .02) * distance(P, cameraPosition));
  gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.);
  if (uOnly >= 0. && (kind != 0 || aPart.y != uOnly)) gl_Position = vec4(2., 2., 2., 1.);
}
`

export const occluderFragment = /* glsl */ `
uniform vec3 uBackground;
uniform float uSolid;
void main() {
  if (uSolid < .01) discard;
  gl_FragColor = vec4(uBackground, uSolid);
}
`

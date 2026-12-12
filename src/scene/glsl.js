// Trozos de GLSL compartidos por la acera y las revistas, para que la luz y las
// sombras de la persiana caigan igual sobre el suelo y sobre el papel.

export const NOISE = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = r * p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}
`;

export const LIGHT = /* glsl */ `
uniform float uTime;
uniform float uNight;
uniform vec3 uSunDir;
uniform float uSpacing;
uniform float uReduced;
uniform vec2 uRes;

vec3 toLin(vec3 c) { return pow(c, vec3(2.2)); }

// 1 = al sol, 0 = a la sombra. g es un punto del suelo.
float sunMask(vec2 g) {
  vec2 dir = normalize(vec2(0.80, -0.60));
  float sway = (sin(uTime * 0.31) * 0.035 + sin(uTime * 0.17 + 1.3) * 0.025) * (1.0 - uReduced);
  float s = dot(g, dir) / 1.08 + sway;
  float tri = abs(fract(s) - 0.5) * 2.0;
  float soft = 0.09 + fwidth(s) * 1.5;
  float lit = smoothstep(0.44 - soft, 0.44 + soft, tri);
  // sombra alargada de un poste, a lo largo de la calle
  float pole = smoothstep(0.30, 0.58, abs(g.x - 3.05 + g.y * 0.04));
  return lit * pole;
}

vec3 lampAt(vec3 P, vec3 N, float k) {
  vec3 lp = vec3(0.7, 4.6, -k * uSpacing + 0.5);
  vec3 d = lp - P;
  float dist = length(d);
  vec3 L = d / dist;
  float cone = smoothstep(0.80, 0.95, L.y);
  float att = 1.0 / (1.0 + 0.05 * dist * dist);
  return vec3(1.0, 0.70, 0.42) * 2.5 * cone * att * max(dot(N, L), 0.0);
}

vec3 shade(vec3 alb, vec3 N, vec3 P, float gloss) {
  // punto del suelo donde cae la sombra de P (proyección según el sol)
  vec2 g = P.xz - uSunDir.xz * (P.y / max(uSunDir.y, 0.05));
  float lit = sunMask(g);
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 day = alb * (vec3(0.30, 0.32, 0.38) + vec3(1.0, 0.82, 0.60) * 1.85 * ndl * lit);
  vec3 V = normalize(cameraPosition - P);
  vec3 H = normalize(uSunDir + V);
  day += vec3(1.0, 0.86, 0.66) * pow(max(dot(N, H), 0.0), 70.0) * gloss * lit;

  float kf = -P.z / uSpacing;
  float k0 = floor(kf);
  vec3 lamp = lampAt(P, N, k0) + lampAt(P, N, k0 + 1.0);
  vec3 night = alb * (vec3(0.030, 0.036, 0.062) + lamp);
  return mix(day, night, uNight);
}

float vignette() {
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  q.x *= uRes.x / uRes.y * 0.75;
  return mix(1.0, 0.72 + 0.1 * uNight, smoothstep(0.25, 0.95, length(q)));
}
`;

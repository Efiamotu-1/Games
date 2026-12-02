/** Shader for a visible light shaft through fog: an open cone that fades toward the ground and the silhouette. */
export const beamVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPosition;
  void main() {
    vUv = uv;
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = viewPosition.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * viewPosition;
  }
`

export const beamFragmentShader = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPosition;
  void main() {
    // Fade toward the ground, at the silhouette, and when the camera is inside the beam.
    // Clamp before pow(): multisampling can push varyings out of range, and a single NaN
    // pixel gets smeared across the whole frame by Bloom.
    float height = pow(clamp(vUv.y, 0.0, 1.0), 1.6);
    float facing = pow(clamp(abs(dot(normalize(vNormalView), normalize(-vViewPosition))), 0.0, 1.0), 2.0);
    float nearFade = smoothstep(0.2, 2.5, length(vViewPosition));
    gl_FragColor = vec4(uColor, height * facing * nearFade * uStrength);
  }
`

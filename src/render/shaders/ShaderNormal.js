import ShaderBase from 'render/shaders/ShaderBase';

var ShaderNormal = ShaderBase.getCopy();
ShaderNormal.vertexName = ShaderNormal.fragmentName = 'ShowNormal';

ShaderNormal.uniforms = {};
ShaderNormal.attributes = {};
ShaderNormal.activeAttributes = {
  vertex: true,
  normal: true,
  material: true
};

ShaderNormal.uniformNames = [];
Array.prototype.push.apply(ShaderNormal.uniformNames, ShaderBase.uniformNames.commonUniforms);

ShaderNormal.vertex = [
  'in vec3 aVertex;',
  'in vec3 aNormal;',
  'in vec3 aMaterial;',
  ShaderBase.strings.vertUniforms,
  'out vec3 vVertex;',
  'out vec3 vNormal;',
  'out float vMasking;',
  'void main() {',
  '  vMasking = aMaterial.z;',
  '  vNormal = mix(aNormal, uEN * aNormal, vMasking);',
  '  vNormal = normalize(uN * vNormal);',
  '  vec4 vertex4 = vec4(aVertex, 1.0);',
  '  vertex4 = mix(vertex4, uEM *vertex4, vMasking);',
  '  vVertex = vec3(uMV * vertex4);',
  '  gl_Position = uMVP * vertex4;',
  '}'
].join('\n');

ShaderNormal.fragment = [
  'in vec3 vVertex;',
  'in vec3 vNormal;',
  'uniform float uAlpha;',
  ShaderBase.strings.fragColorUniforms,
  ShaderBase.strings.fragColorFunction,
  'void main() {',
  '  pc_fragColor = encodeFragColor(sRGBToLinear(getNormal() * 0.5 + 0.5), uAlpha);',
  '}'
].join('\n');

export default ShaderNormal;

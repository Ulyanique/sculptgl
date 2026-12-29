import ShaderBase from 'render/shaders/ShaderBase';
import Attribute from 'render/Attribute';

var ShaderUV = ShaderBase.getCopy();
ShaderUV.vertexName = ShaderUV.fragmentName = 'ShowUV';

ShaderUV.texPath = 'resources/uv.png';

ShaderUV.uniforms = {};
ShaderUV.attributes = {};

ShaderUV.uniformNames = ['uTexture0', 'uAlbedo'];
Array.prototype.push.apply(ShaderUV.uniformNames, ShaderBase.uniformNames.commonUniforms);

ShaderUV.vertex = [
  'in vec3 aVertex;',
  'in vec3 aNormal;',
  'in vec3 aColor;',
  'in vec2 aTexCoord;',
  'in vec3 aMaterial;',
  ShaderBase.strings.vertUniforms,
  'out vec3 vVertex;',
  'out vec3 vNormal;',
  'out vec3 vColor;',
  'out vec2 vTexCoord;',
  'out float vMasking;',
  'uniform vec3 uAlbedo;',
  'void main() {',
  '  vColor = uAlbedo.x >= 0.0 ? uAlbedo : aColor;',
  '  vTexCoord = aTexCoord;',
  '  vMasking = aMaterial.z;',
  '  vNormal = mix(aNormal, uEN * aNormal, vMasking);',
  '  vNormal = normalize(uN * vNormal);',
  '  vec4 vertex4 = vec4(aVertex, 1.0);',
  '  vertex4 = mix(vertex4, uEM *vertex4, vMasking);',
  '  vVertex = vec3(uMV * vertex4);',
  '  gl_Position = uMVP * vertex4;',
  '}'
].join('\n');

ShaderUV.fragment = [
  'uniform sampler2D uTexture0;',
  'in vec3 vVertex;',
  'in vec3 vNormal;',
  'in vec3 vColor;',
  'in vec2 vTexCoord;',
  'uniform float uAlpha;',
  ShaderBase.strings.fragColorUniforms,
  ShaderBase.strings.fragColorFunction,
  'void main() {',
  '  vec3 color = sRGBToLinear(texture(uTexture0, vTexCoord).rgb) * sRGBToLinear(vColor);',
  '  pc_fragColor = encodeFragColor(color, uAlpha);',
  '}'
].join('\n');

ShaderUV.draw = ShaderBase.draw;
ShaderUV.drawBuffer = ShaderBase.drawBuffer;
ShaderUV.getOrCreate = ShaderBase.getOrCreate;
ShaderUV.initUniforms = ShaderBase.initUniforms;
ShaderUV.initAttributes = function (gl) {
  ShaderBase.initAttributes.call(this, gl);
  ShaderUV.attributes.aTexCoord = new Attribute(gl, ShaderUV.program, 'aTexCoord', 2, gl.FLOAT);
};
ShaderUV.bindAttributes = function (mesh) {
  ShaderBase.bindAttributes.call(this, mesh);
  ShaderUV.attributes.aTexCoord.bindToBuffer(mesh.getTexCoordBuffer());
};
ShaderUV.updateUniforms = function (mesh, main) {
  var gl = mesh.getGL();
  var uniforms = this.uniforms;

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, this.getOrCreateTexture0(gl, ShaderUV.texPath, main) || this.getDummyTexture(gl));
  gl.uniform1i(uniforms.uTexture0, 0);

  gl.uniform3fv(uniforms.uAlbedo, mesh.getAlbedo());
  ShaderBase.updateUniforms.call(this, mesh, main);
};

export default ShaderUV;

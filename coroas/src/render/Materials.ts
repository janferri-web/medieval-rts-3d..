export function patchMaterial(material, opts, shader?) {
  if (shader) material.onBeforeCompile = shader;
  return material;
}

// Modelos da Poly Haven (CC0) para a banca e os itens: escolhe a peca, simplifica, reduz e recolore.
// OFICINA = pasta com nm/ (npm: @gltf-transform/*, meshoptimizer, sharp) e ph/<modelo>/<modelo>.gltf (1k)
// Uso, na raiz do projeto: OFICINA=... node tools/mercado/modelos.mjs [nome ...]
import {createRequire} from 'module';
const S=process.env.OFICINA;
const r=createRequire(S+'/nm/package.json');
const {NodeIO}=r('@gltf-transform/core'); const {ALL_EXTENSIONS}=r('@gltf-transform/extensions'); const F=r('@gltf-transform/functions'); const {MeshoptSimplifier}=r('meshoptimizer'); const sharp=r('sharp');
const OUT='assets/market/';
// nome: [origem, filtro, triangulos, textura, tons por luminancia, metal/aspereza forcados]
const L={
 calice:['brass_goblets',/goblet_02/,1500,512,[[38,40,46],[150,152,160],[255,255,255]]],
 buzio:['lambis_shell',/./,2400,512],
 elefante_jade:['carved_wooden_elephant',/./,1700,512,[[6,40,26],[44,132,88],[178,226,186]],{metal:0,rough:.22}],
 rocha_a:['moon_rock_02',/./,700,512], rocha_b:['moon_rock_03',/./,800,512], rocha_c:['moon_rock_07',/./,800,512],
 raiz:['food_ginger_01',/./,1300,512,[[92,44,8],[222,146,40],[255,226,140]],{metal:0,rough:.5}],
 katana_velha:['antique_katana_01',/./,1500,512,[[48,30,24],[150,104,78],[236,214,196]]],
 vaso_latao:['brass_vase_02',/./,1300,512], anfora_latao:['brass_vase_03',/./,900,256], vaso_alto:['brass_vase_01',/./,1300,256],
 vaso_azul:['antique_ceramic_vase_01',/./,1100,512],
 almofadas:['throw_pillows_01',/./,1100,512], cesto:['wicker_basket_02',/base/,1300,512], tigela:['wooden_bowl_02',/./,500,256],
 lampiao_diya:['brass_diya_lantern',/^brass_diya_lantern$/,1400,256],
};
const only=process.argv.slice(2);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS); await MeshoptSimplifier.ready;
const tri=d=>d.getRoot().listMeshes().flatMap(m=>m.listPrimitives()).reduce((a,p)=>a+(p.getIndices()?p.getIndices().getCount():p.getAttribute('POSITION').getCount())/3,0);
for(const [k,[src,keep,want,size,tones,force]] of Object.entries(L)){ if(only.length&&!only.includes(k))continue;
 const d=await io.read(`${S}/ph/${src}/${src}.gltf`);
 for(const n of d.getRoot().listNodes()) if(n.getMesh()&&!keep.test(n.getName())) n.dispose();
 await d.transform(F.prune(),F.dedup(),F.flatten(),F.join(),F.weld());
 const t0=tri(d); if(t0>want) await d.transform(F.simplify({simplifier:MeshoptSimplifier,ratio:want/t0,error:.02}));
 for(const m of d.getRoot().listMaterials()){ if(force){m.setMetallicFactor(force.metal).setRoughnessFactor(force.rough).setMetallicRoughnessTexture(null)} m.setOcclusionTexture(null); m.setDoubleSided(false)
  if(tones){const t=m.getBaseColorTexture(); const {data,info}=await sharp(Buffer.from(t.getImage())).greyscale().normalise().raw().toBuffer({resolveWithObject:true}); const o=Buffer.alloc(info.width*info.height*3);
   for(let i=0;i<info.width*info.height;i++){const v=data[i*info.channels]/255*2; const a=tones[v<1?0:1],b=tones[v<1?1:2],f=v<1?v:v-1; for(let c=0;c<3;c++)o[i*3+c]=a[c]+(b[c]-a[c])*f}
   t.setImage(await sharp(o,{raw:{width:info.width,height:info.height,channels:3}}).jpeg({quality:92}).toBuffer()).setMimeType('image/jpeg')}}
 await d.transform(F.prune());
 for(const t of d.getRoot().listTextures()) t.setImage(await sharp(Buffer.from(t.getImage())).resize(size,size).jpeg({quality:82}).toBuffer()).setMimeType('image/jpeg');
 // origem no meio da base
 const {min,max}=F.getBounds(d.getRoot().listScenes()[0]); const c=[-(min[0]+max[0])/2,-min[1],-(min[2]+max[2])/2];
 for(const n of d.getRoot().listNodes()) {const p=n.getTranslation(); n.setTranslation([p[0]+c[0],p[1]+c[1],p[2]+c[2]])}
 const b=await io.writeBinary(d); const fs=await import('fs'); fs.writeFileSync(OUT+k+'.glb',b);
 console.log(k,Math.round(t0),'->',Math.round(tri(d)),(b.length/1024|0)+'K',max.map((v,i)=>(v-min[i]).toFixed(2)).join(' '),d.getRoot().listNodes().length,'nos');
}

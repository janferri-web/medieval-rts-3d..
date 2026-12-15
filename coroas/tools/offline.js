import fs from "node:fs";
import path from "node:path";
const root = "dist",
  files = {};
let html = fs.readFileSync(root + "/index.html", "utf8");
let js = fs.readFileSync(
  root + html.match(/src="(\/assets\/.*?js)"/)[1],
  "utf8",
);
let css = fs.readFileSync(
  root + html.match(/href="(\/assets\/.*?css)"/)[1],
  "utf8",
);
for (const key of fs.readdirSync("public", { recursive: true })) {
  const file = path.join("public", key);
  if (!fs.statSync(file).isFile()) continue;
  const mime = key.endsWith(".webp")
    ? "image/webp"
    : key.endsWith(".json")
      ? "application/json"
      : "application/octet-stream";
  files[key.split(path.sep).join("/")] = [
    mime,
    fs.readFileSync(file).toString("base64"),
  ];
}
// O Vite publica o GLB como binário próprio. Só o HTML portátil incorpora a cópia base64.
for (const file of fs.readdirSync(path.join(root, "assets"))) {
  if (!file.endsWith(".glb")) continue;
  files["assets/" + file] = [
    "model/gltf-binary",
    fs.readFileSync(path.join(root, "assets", file)).toString("base64"),
  ];
}
const boot = `const files=${JSON.stringify(files)}
const urls={}
window.assetPath=src=>{
 const key=src.replace(/^\\.?\\//,'')
 if(!files[key])return src
 if(!urls[key]){
 const [mime,raw]=files[key]
 const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
 urls[key]=URL.createObjectURL(new Blob([bytes],{type:mime}))
 }
 return urls[key]
}
`;
html = html
  .replace(/<script type="module".*?<\/script>/, "")
  .replace(/<link rel="stylesheet".*?>/, () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () =>
      "<script>" +
      boot +
      '</script><script type="module">' +
      js.replaceAll("</script", "<\\/script") +
      "</script></body>",
  );
fs.writeFileSync("Tres-Coroas.html", html);

const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const catalogPath = path.join(root, "config/v39-audio-catalog.json");

function listBgm(folder = path.join(root, "assets/audio/bgm")) {
  return fs.readdirSync(folder, {recursive:true, withFileTypes:true})
    .filter(entry => entry.isFile() && /\.(mp3|wav|ogg|flac|m4a|aac|opus|webm)$/i.test(entry.name))
    .map(entry => path.relative(folder, path.join(entry.parentPath ?? entry.path, entry.name)).split(path.sep).join("/"))
    .sort();
}

function audioCatalog() {
  return {...JSON.parse(fs.readFileSync(catalogPath,"utf8")), bgm:listBgm()};
}

function syncAudioCatalog() {
  const catalog = audioCatalog();
  if (JSON.stringify(catalog) !== JSON.stringify(JSON.parse(fs.readFileSync(catalogPath,"utf8")))) {
    fs.writeFileSync(catalogPath, JSON.stringify(catalog,null,2)+"\n");
  }
}

module.exports = {listBgm, audioCatalog, syncAudioCatalog};

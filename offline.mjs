import {clipBounds, mercatorFraction} from './geometry.mjs';
import {id} from './data.mjs';

export const region = [-116.225,49.616,-115.900,49.774];
export const layers = {
  satellite:{name:'Satellite',path:'./imagery/kimberley.jpg',attribution:'Contains modified Copernicus Sentinel data (2025)'},
  topo:{name:'Topographic',path:'./imagery/kimberley-topo.jpg',attribution:'Copernicus WorldDEM-30 · © OpenStreetMap contributors'},
  street:{name:'Street',path:'./imagery/kimberley-street.jpg',attribution:'© OpenStreetMap contributors'}
};
export const detailLevels = {overview:{name:'Overview',scale:.32},standard:{name:'Standard',scale:.65},native:{name:'Full detail',scale:1}};
export const corners = ([w,s,e,n]) => [[s,w],[n,e]];
export const mapBounds = b => [b.getWest(),b.getSouth(),b.getEast(),b.getNorth()];
const contains = ([w,s,e,n], {lng,lat}) => lng >= w && lng <= e && lat >= s && lat <= n;
export const megabytes = bytes => bytes >= 1e6 ? (bytes / 1e6).toFixed(1) + ' MB' : Math.max(1,Math.round(bytes / 1000)) + ' KB';

export function cropDimensions(bounds, detail) {
  const valid = clipBounds(bounds, region);
  if (!valid) return null;
  const [w,s,e,n] = valid;
  const [left,top] = mercatorFraction(region,[w,n]);
  const [right,bottom] = mercatorFraction(region,[e,s]);
  const scale = detailLevels[detail].scale;
  const width = Math.max(1, Math.round((right - left) * 2400 * scale));
  const height = Math.max(1, Math.round((bottom - top) * 1780 * scale));
  return {valid,left,top,right,bottom,width,height};
}

export async function createCrop(bounds, layer, detail, name) {
  const size = cropDimensions(bounds,detail);
  if (!size) throw Error('Select an area inside the Kimberley map coverage.');
  const {valid,left,top,right,bottom,width,height} = size;
  const response = await fetch(layers[layer].path,{cache:'no-store'});
  if (!response.ok) throw Error('Connect to the internet to download this map.');
  const source = URL.createObjectURL(await response.blob());
  const image = new Image();
  try {
    await new Promise((resolve,reject) => {
      image.onload = resolve;
      image.onerror = () => reject(Error('The source map image could not be opened.'));
      image.src = source;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image,left * image.width,top * image.height,
      (right - left) * image.width,(bottom - top) * image.height,0,0,width,height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve,'image/jpeg',.88));
    if (!blob) throw Error('The device could not prepare the map image.');
    return {id:id(),type:'image',name,layer,detail,bounds:valid,blob,bytes:blob.size};
  } finally {
    URL.revokeObjectURL(source);
  }
}

function tileBox(z,x,y) {
  const n = 2 ** z;
  const lon = col => col / n * 360 - 180;
  const lat = row => Math.atan(Math.sinh(Math.PI * (1 - 2 * row / n))) * 180 / Math.PI;
  return [lon(x),lat(y+1),lon(x+1),lat(y)];
}

const tilePath = /^(?:[^/]+\/)?(\d{1,2})\/(\d+)\/(\d+)\.(png|jpe?g|webp)$/i;

export async function importTiles(file,layer,attribution) {
  if (file.size > 120_000_000) throw Error('Use a ZIP package smaller than 120 MB.');
  const input = new Uint8Array(await file.arrayBuffer());
  let uncompressed = 0;
  let count = 0;
  const contents = globalThis.fflate.unzipSync(input,{filter:({name,originalSize}) => {
    if (!tilePath.test(name)) return false;
    uncompressed += originalSize;
    count++;
    if (uncompressed > 150_000_000 || count > 12000) throw Error('Tile packages are limited to 150 MB uncompressed and 12,000 tiles.');
    return true;
  }});
  const tiles = {};
  const bounds = [180,90,-180,-90];
  let minZoom = 24;
  let maxZoom = 0;
  let bytes = 0;
  for (const [name,data] of Object.entries(contents)) {
    const [,zs,xs,ys,ext] = name.match(tilePath);
    const [z,x,y] = [Number(zs),Number(xs),Number(ys)];
    if (z > 22 || x >= 2 ** z || y >= 2 ** z) continue;
    const extension = ext.toLowerCase();
    const mime = extension.startsWith('jp') ? 'jpeg' : extension;
    const key = [z,x,y].join('/');
    if (Object.hasOwn(tiles,key)) throw Error('The ZIP contains duplicate tile coordinates.');
    tiles[key] = new Blob([data],{type:'image/' + mime});
    bytes += data.byteLength;
    minZoom = Math.min(minZoom,z);
    maxZoom = Math.max(maxZoom,z);
    const box = tileBox(z,x,y);
    for (let i = 0;i < 4;i++) bounds[i] = i < 2 ? Math.min(bounds[i],box[i]) : Math.max(bounds[i],box[i]);
  }
  if (!bytes) throw Error('No raster XYZ files were found. Use z/x/y.png, .jpg or .webp.');
  return {id:id(),name:file.name.slice(0,100),type:'tiles',layer,tiles,bounds,minZoom,maxZoom,bytes,attribution};
}

export function covers(entry, point, zoom) {
  if (entry.type === 'image') return contains(entry.bounds, point);
  const z = Math.max(0, Math.min(entry.maxZoom, Math.round(zoom)));
  const n = 2 ** z;
  const x = Math.floor((point.lng + 180) / 360 * n);
  const y = Math.floor((1 - Math.asinh(Math.tan(point.lat * Math.PI / 180)) / Math.PI) * n / 2);
  return Object.hasOwn(entry.tiles,[z,x,y].join('/'));
}

export function imageOrTiles(L, entry) {
  if (entry.type === 'image') {
    const url = URL.createObjectURL(entry.blob);
    const overlay = L.imageOverlay(url,corners(entry.bounds),{pane:'savedRaster'});
    overlay.once('remove',() => URL.revokeObjectURL(url));
    return overlay;
  }
  const layer = L.gridLayer({noWrap:true,bounds:corners(entry.bounds),minZoom:entry.minZoom,maxNativeZoom:entry.maxZoom,pane:'savedRaster'});
  layer.createTile = function(coords) {
    const tile = document.createElement('img');
    tile.alt = '';
    const blob = entry.tiles[[coords.z,coords.x,coords.y].join('/')];
    if (blob) {
      const url = URL.createObjectURL(blob);
      const revoke = () => URL.revokeObjectURL(url);
      tile.addEventListener('load',revoke,{once:true});
      tile.addEventListener('error',revoke,{once:true});
      tile._firelineRelease = revoke;
      tile.src = url;
    }
    return tile;
  };
  layer.on('tileunload',event => event.tile._firelineRelease?.());
  return layer;
}

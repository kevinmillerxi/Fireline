import {validPoint, validatePolygon} from './geometry.mjs';

export const areaKinds = {boundary:'Work boundary',completed:'Completed',inprogress:'In progress',hazard:'Exclusion / hazard'};
export const markerKinds = ['Equipment','Access roads','Trails','Hazards','Fuel and supplies','Log piles','Needs attention','Other'];
export const id = () => globalThis.crypto.randomUUID();
export const newProject = name => ({id:id(),name,areas:[],markers:[],tracks:[]});

const nameOf = (value, fallback) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 100) : fallback;
const coordinates = value => {
  if (!validPoint(value)) throw Error('The file contains invalid WGS84 coordinates.');
  return value.slice(0, 2);
};
const areaKind = key => Object.hasOwn(areaKinds, key) ? key : 'boundary';
const markerKind = key => markerKinds.includes(key) ? key : 'Other';
const array = value => {
  if (!Array.isArray(value)) throw Error('Unsupported project file structure.');
  return value;
};

export function validateProject(raw, preserveIds = false) {
  const identifier = value => preserveIds && typeof value === 'string' ? value : id();
  const project = newProject(nameOf(raw.name, 'Imported project'));
  project.id = identifier(raw.id);
  if (raw.sample === true) project.sample = true;
  project.areas = array(raw.areas).map(area => ({
    id:identifier(area.id),name:nameOf(area.name, 'Unnamed area'),kind:areaKind(area.kind),
    polygon:validatePolygon(area.polygon)
  }));
  project.markers = array(raw.markers).map(marker => ({
    id:identifier(marker.id),name:nameOf(marker.name, 'Unnamed marker'),kind:markerKind(marker.kind),point:coordinates(marker.point)
  }));
  project.tracks = array(raw.tracks).map(track => ({
    id:identifier(track.id),name:nameOf(track.name, 'Unnamed track'),visible:track.visible !== false,
    segments:array(track.segments).map(segment => array(segment).map(point => {
      const pair = coordinates(point);
      if (Number.isFinite(point[2])) pair.push(point[2]);
      if (Number.isFinite(point[3])) pair.push(point[3]);
      return pair;
    }).filter(segment => segment.length)).filter(segment => segment.length)
  })).filter(track => track.segments.length);
  return project;
}

export function asGeoJSON(project) {
  const feature = (geometry, name, kind, visible) => ({
    type:'Feature',geometry,properties:{name,kind,...(visible === undefined ? {} : {visible})}
  });
  return {
    type:'FeatureCollection',name:project.name,features:[
      ...project.areas.map(({polygon,name,kind}) => feature({type:'Polygon',coordinates:polygon},name,kind)),
      ...project.markers.map(({point,name,kind}) => feature({type:'Point',coordinates:point},name,kind)),
      ...project.tracks.filter(track => track.segments.some(segment => segment.length >= 2)).map(({segments,name,visible}) =>
        feature({type:'MultiLineString',coordinates:segments.filter(s => s.length >= 2).map(s => s.map(p => p.slice(0, 2)))},name,'track',visible))
    ]
  };
}

export function fromGeoJSON(data, fallbackName) {
  const project = newProject(nameOf(data.name, fallbackName));
  function add(geometry, props = {}) {
    if (!geometry) return;
    if (geometry.type === 'GeometryCollection') {
      geometry.geometries.forEach(child => add(child, props));
      return;
    }
    const {type, coordinates: values} = geometry;
    if (type === 'Polygon' || type === 'MultiPolygon') {
      for (const polygon of type === 'Polygon' ? [values] : values) {
        project.areas.push({id:id(),name:nameOf(props.name,'Imported area'),kind:areaKind(props.kind),polygon:validatePolygon(polygon)});
      }
    } else if (type === 'Point' || type === 'MultiPoint') {
      for (const point of type === 'Point' ? [values] : values) {
        project.markers.push({id:id(),name:nameOf(props.name,'Imported marker'),kind:markerKind(props.kind),point:coordinates(point)});
      }
    } else if (type === 'LineString' || type === 'MultiLineString') {
      const lines = (type === 'LineString' ? [values] : values).map(line => line.map(coordinates)).filter(line => line.length > 1);
      if (lines.length) project.tracks.push({id:id(),name:nameOf(props.name,'Imported track'),segments:lines,visible:props.visible !== false});
    }
  }
  if (data.type === 'FeatureCollection') array(data.features).forEach(f => add(f.geometry,f.properties ?? {}));
  else if (data.type === 'Feature') add(data.geometry,data.properties ?? {});
  else add(data);
  if (!project.areas.length && !project.markers.length && !project.tracks.length) throw Error('No supported map features were found.');
  return project;
}

const xml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]);
const coordText = points => points.map(point => point.slice(0, 2).join(',')).join(' ');
const linearRing = points => '<LinearRing><coordinates>' + coordText(points) + '</coordinates></LinearRing>';

export function asKML(project) {
  const placemarks = asGeoJSON(project).features.map(({geometry:g,properties:p}) => {
    let body;
    if (g.type === 'Polygon') {
      const [outer,...holes] = g.coordinates;
      body = '<Polygon><outerBoundaryIs>' + linearRing(outer) + '</outerBoundaryIs>'
        + holes.map(r => '<innerBoundaryIs>' + linearRing(r) + '</innerBoundaryIs>').join('') + '</Polygon>';
    } else if (g.type === 'Point') {
      body = '<Point><coordinates>' + coordText([g.coordinates]) + '</coordinates></Point>';
    } else {
      body = '<MultiGeometry>' + g.coordinates.map(line =>
        '<LineString><coordinates>' + coordText(line) + '</coordinates></LineString>').join('') + '</MultiGeometry>';
    }
    return '<Placemark><name>' + xml(p.name) + '</name><ExtendedData><Data name="firelineKind"><value>'
      + xml(p.kind) + '</value></Data><Data name="firelineVisible"><value>' + (p.visible !== false)
      + '</value></Data></ExtendedData>' + body + '</Placemark>';
  });
  return '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>'
    + xml(project.name) + '</name>' + placemarks.join('') + '</Document></kml>';
}

export function fromKML(text, fallbackName) {
  const doc = new DOMParser().parseFromString(text,'application/xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'kml') throw Error('Invalid KML file.');
  const children = (element, name) => Array.from(element?.children ?? []).filter(node => node.localName === name);
  const child = (element, name) => children(element,name)[0];
  const tuples = node => {
    const text = child(node,'coordinates')?.textContent.trim();
    return text ? text.split(/\s+/).map(tuple => tuple.split(',').map(value => value.trim() === '' ? NaN : Number(value))) : [];
  };
  const features = [];
  for (const placemark of doc.getElementsByTagNameNS('*','Placemark')) {
    const values = new Map(children(child(placemark,'ExtendedData'),'Data').map(node => [
      node.getAttribute('name'),child(node,'value')?.textContent
    ]));
    const properties = {name:child(placemark,'name')?.textContent,kind:values.get('firelineKind'),visible:values.get('firelineVisible') !== 'false'};
    const lines = [];
    function parse(element) {
      if (element.localName === 'MultiGeometry') Array.from(element.children).forEach(parse);
      else if (element.localName === 'LineString') lines.push(tuples(element));
      else if (element.localName === 'Track') lines.push(children(element,'coord').map(n => n.textContent.trim().split(/\s+/).map(Number)));
      else if (element.localName === 'MultiTrack') children(element,'Track').forEach(parse);
      else if (element.localName === 'Polygon') {
        const outer = tuples(child(child(element,'outerBoundaryIs'),'LinearRing'));
        const holes = children(element,'innerBoundaryIs').map(n => tuples(child(n,'LinearRing')));
        features.push({type:'Feature',properties,geometry:{type:'Polygon',coordinates:[outer,...holes]}});
      } else if (element.localName === 'Point') {
        features.push({type:'Feature',properties,geometry:{type:'Point',coordinates:tuples(element)[0]}});
      }
    }
    Array.from(placemark.children).forEach(parse);
    if (lines.length) features.push({type:'Feature',properties,geometry:{type:'MultiLineString',coordinates:lines}});
  }
  const name = child(child(doc.documentElement,'Document'),'name')?.textContent;
  return fromGeoJSON({type:'FeatureCollection',name,features},fallbackName);
}

let db;
function openDatabase() {
  if (!db) {
    db = new Promise((resolve,reject) => {
      const request = indexedDB.open('fireline-local-v1',1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('state');
        request.result.createObjectStore('maps',{keyPath:'id'});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => { db = undefined; throw error; });
  }
  return db;
}

export async function database(store, mode, operation) {
  const connection = await openDatabase();
  return new Promise((resolve,reject) => {
    const tx = connection.transaction(store,mode);
    const request = operation(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error ?? Error('Local storage transaction was interrupted.'));
    tx.onerror = () => reject(tx.error ?? request.error);
  });
}

export const loadState = () => database('state','readonly',store => store.get('main'));
export const saveState = state => database('state','readwrite',store => store.put(state,'main'));
export const loadMaps = () => database('maps','readonly',store => store.getAll());
export const putMap = entry => database('maps','readwrite',store => store.put(entry));
export const removeMap = key => database('maps','readwrite',store => store.delete(key));

// Keep the invitation local and outside project backups. Sharing consent is session-only.
export const loadCrewInvite = () => database('state','readonly',store => store.get('crew-invite'));
export const saveCrewInvite = invite => database('state','readwrite',store => store.put(invite,'crew-invite'));
export const removeCrewInvite = () => database('state','readwrite',store => store.delete('crew-invite'));

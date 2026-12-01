import {fieldGuide} from './field-guide.mjs';
import {newInvite,openCrew,crewRelay,crewIcons} from './crew.mjs';
import {endpoint,publishableKey} from './crew-config.mjs';
import {areaStats, boundaryStatus, hectares, acres, polygonArea, validatePolygon, samePoint} from './geometry.mjs';
import {sampleProject} from './sample.mjs';
import {icon} from './icons.mjs';
import {areaKinds,markerKinds,id,newProject,validateProject,asGeoJSON,fromGeoJSON,asKML,fromKML,loadState,saveState,loadMaps,putMap,removeMap,loadCrewInvite,saveCrewInvite,removeCrewInvite} from './data.mjs?v=13';
import {region,layers,detailLevels,corners,mapBounds,megabytes,cropDimensions,createCrop,importTiles,covers,imageOrTiles} from './offline.mjs';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const dup = value => structuredClone(value);
const formatNumber = new Intl.NumberFormat(undefined,{maximumFractionDigits:1,minimumFractionDigits:1});
const areaText = value => formatNumber.format(hectares(value)) + ' ha';
const pointOf = p => [p[1],p[0]];
const safeName = name => name.trim().slice(0,100);
const colors = {boundary:'#f5d94d',completed:'#79e48d',inprogress:'#ffae54',hazard:'#ff756b'};
const markerIcons = {'Equipment':'equipment','Hazards':'hazard'};
const actionsHTML = (...buttons) => '<div class="actions">' + buttons.join('') + '</div>';
const button = (label, action, style = 'secondary', key = '') => '<button class="' + style
  + '" data-action="' + action + '" data-key="' + escape(key) + '">' + escape(label) + '</button>';
const entry = (title, subtitle, controls) => '<div class="entry"><strong>' + escape(title) + '</strong>'
  + (subtitle ? '<small>' + escape(subtitle) + '</small>' : '') + controls + '</div>';
const hint = text => '<p class="hint">' + escape(text) + '</p>';
const option = (key,label,selected) => '<option value="' + escape(key) + '"' + (key === selected ? ' selected' : '') + '>' + escape(label) + '</option>';
const defaultState = () => ({
  projects:[dup(sampleProject)], active:'bootleg-demo', layer:'satellite',
  settings:{visual:true,sound:false,vibrate:false}, units:'ha', draft:null
});

document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
const map = L.map('map',{zoomControl:false,zoomSnap:.25,attributionControl:true,minZoom:5,maxZoom:21,worldCopyJump:false});
map.attributionControl.setPrefix('<a href="https://leafletjs.com/" target="_blank" rel="noopener">Leaflet</a>');
L.control.scale({imperial:false,position:'bottomleft'}).addTo(map);
map.createPane('previewRaster').style.zIndex = '245';
map.createPane('savedRaster').style.zIndex = '250';
map.createPane('coveragePane').style.zIndex = '350';
const shapes = L.layerGroup().addTo(map);
const labels = L.layerGroup().addTo(map);
const drafts = L.layerGroup().addTo(map);
const gpsLayers = L.layerGroup().addTo(map);
const crewLayers = L.layerGroup().addTo(map);
const rasters = L.layerGroup().addTo(map);
const coverageLayer = L.layerGroup().addTo(map);
const tracking = L.layerGroup().addTo(map);
const siteDialog = $('#panel');
const input = $('#file-input');
let fileHandler;
let state = defaultState();
let savedMaps = [];
let stats = {combined:[]};
let edit = null;
let selectedBoundary;
let previewReady = false;
let layerToken = 0;
let lastAttribution = '';
let saveQueue = Promise.resolve();
let saveFailure = false;
let watchId = null;
let gpsFix = null;
let gpsError = '';
let gpsRequested = false;
let centerOnFix = false;
let manuallyWatching = false;
let lastStoredFix = 0;
let lastWarning = '';
let soundContext;
let toastTimer;
let activeMarkerDraft;
let offlineSelection;
let mapBusy = false;
let storageFailed = false;
let initialized = false;
let crewSession;
let crewTimer;
let crewRequest;
let crewStopping = false;
let crewJoining = false;
let crewPositions = [];
let sharedName = '';
let crewShareUntil = 0;
let crewShareTimer;
const crewShiftHours = [1,4,8,10,12];
let crewIcon = 'circle';
let crewOnline = true;
const exchangeCrew = crewRelay(endpoint,publishableKey);

const project = () => state.projects.find(p => p.id === state.active) ?? state.projects[0];

function notify(message, timeout = 3300) {
  const item = $('#toast');
  clearTimeout(toastTimer);
  item.textContent = message;
  item.hidden = false;
  toastTimer = setTimeout(() => { item.hidden = true; },timeout);
}
function report(error) {
  const message = error?.message || 'The operation could not be completed.';
  if (siteDialog.open) {
    $('#panel-body .panel-error')?.remove();
    const status = document.createElement('p');
    status.className = 'hint panel-error map-message';
    status.setAttribute('role','alert');
    status.textContent = message;
    $('#panel-body').prepend(status);
    status.scrollIntoView({block:'nearest'});
  } else if (edit && $('#outline-error')) {
    const status = $('#outline-error');
    status.hidden = false;
    status.textContent = message;
  } else notify(message,6500);
}
function persist() {
  const snapshot = dup(state);
  const task = saveQueue.then(() => saveState(snapshot));
  saveQueue = task.catch(() => {});
  task.then(() => { saveFailure = false; }).catch(() => {
    if (!saveFailure) notify('Local save failed. Keep FireLine open and export a backup.',9000);
    saveFailure = true;
  });
  return task;
}
function showPanel(title, html) {
  $('#sidebar').classList.remove('open');
  $('#panel-title').textContent = title;
  $('#panel-body').innerHTML = html;
  if (!siteDialog.open) siteDialog.showModal();
}
function closePanel() { if (siteDialog.open) siteDialog.close(); }
function confirmPanel(message, action, key, label = 'Delete') {
  showPanel('Confirm change',hint(message) + actionsHTML(button('Cancel','dismiss'),button(label,action,'danger',key)));
}
function pickFile(accept, handler) {
  fileHandler = handler;
  input.accept = accept;
  input.value = '';
  input.click();
}
input.addEventListener('change',() => {
  const file = input.files[0];
  if (file && fileHandler) Promise.resolve(fileHandler(file)).catch(report);
});

function addPlace(center, title, detail) {
  const html = '<div class="map-place">' + escape(title) + (detail ? '<br><small>' + escape(detail) + '</small>' : '') + '</div>';
  L.marker(center,{interactive:false,keyboard:false,icon:L.divIcon({html,className:'',iconSize:[145,32],iconAnchor:[5,16]})}).addTo(labels);
}

function applyLayer() {
  const token = ++layerToken;
  rasters.clearLayers();
  coverageLayer.clearLayers();
  previewReady = false;
  const layer = layers[state.layer];
  const packages = savedMaps.filter(entry => entry.layer === state.layer);
  if (lastAttribution) map.attributionControl.removeAttribution(lastAttribution);
  const sourceCredit = text => text.includes('OpenStreetMap') ? text.replace('© OpenStreetMap contributors',
    '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>') : text;
  lastAttribution = [sourceCredit(layer.attribution),...new Set(packages.map(entry => entry.attribution).filter(Boolean).map(escape))].join(' · ');
  map.attributionControl.addAttribution(lastAttribution);
  $('#layer-label').textContent = layer.name;
  const preview = L.imageOverlay(layer.path,corners(region),{pane:'previewRaster',className:state.layer === 'satellite' ? 'satellite' : ''});
  preview.on('load error',event => {
    if (token !== layerToken) return;
    previewReady = event.type === 'load';
    updateCoverage();
  });
  if (navigator.onLine) preview.addTo(rasters);
  for (const entry of packages) {
    imageOrTiles(L,entry).addTo(rasters);
    L.rectangle(corners(entry.bounds),{pane:'coveragePane',interactive:false,color:'#9adbc8',opacity:.65,weight:1.5,
      fill:false,dashArray:'6 5'}).addTo(coverageLayer);
  }
  labels.clearLayers();
  addPlace([49.651111,-116.174445],'Bootleg Mountain','');
  addPlace([49.684722,-115.981389],'Kimberley','British Columbia');
  updateCoverage();
}

function updateCoverage() {
  const center = map.getCenter();
  const matching = savedMaps.filter(entry => entry.layer === state.layer);
  const saved = matching.some(entry => covers(entry,center,map.getZoom()));
  const view = map.getBounds();
  const fullySaved = matching.some(entry => entry.type === 'image'
    && covers(entry,view.getSouthWest(),map.getZoom()) && covers(entry,view.getNorthEast(),map.getZoom()));
  const regionVisible = covers({type:'image',bounds:region},center,map.getZoom());
  $('#coverage').textContent = fullySaved ? 'Offline map · visible area saved'
    : saved ? 'Offline map at map center'
      : previewReady && regionVisible ? 'Preview · map center not saved' : 'No map coverage at map center';
  const online = navigator.onLine;
  const connection = $('#connection');
  connection.classList.toggle('off',!online);
  connection.querySelector('span').textContent = online ? 'Online' : 'Offline';
}

function fitWorkBounds(coords) {
  const {x,y} = map.getSize();
  const mobile = window.matchMedia('(max-width: 680px)').matches;
  map.fitBounds(coords,{
    paddingTopLeft:[24,Math.min(y * .29,mobile ? 146 : 120)],
    paddingBottomRight:[Math.min(x * .18,70),Math.min(y * .28,145)],
    maxZoom:17,
    animate:false
  });
}

function fitProject() {
  const p = project();
  const boundaries = p.areas.filter(area => area.kind === 'boundary');
  const coords = boundaries.length ? boundaries.flatMap(area => area.polygon[0].map(pointOf)) : [
    ...p.areas.flatMap(a => a.polygon[0].map(pointOf)),...p.markers.map(m => pointOf(m.point)),
    ...p.tracks.filter(t => t.visible).flatMap(t => t.segments.flatMap(s => s.map(pointOf)))
  ];
  if (coords.length) fitWorkBounds(coords);
  else map.setView([49.687,-116.018],13.25);
}

function updateMapSummary() {
  const p = project();
  const boundary = p.areas.find(area => area.kind === 'boundary' && area.id === selectedBoundary);
  const summary = $('#map-work-summary');
  summary.hidden = !stats.total || Boolean(edit || activeMarkerDraft || offlineSelection);
  if (summary.hidden) return;
  const progress = boundary ? areaStats([boundary.polygon],stats.completion) : stats;
  const format = value => state.units === 'acres' ? formatNumber.format(acres(value)) + ' ac' : areaText(value);
  $('#map-work-name').textContent = boundary?.name ?? p.name;
  $('#map-work-progress').textContent = Math.round(progress.percent) + '% complete · '
    + format(progress.done) + ' of ' + format(progress.total);
}

function updateProject() {
  const p = project();
  $('#project-name').textContent = p.name;
  $('#project-sub').textContent = p.sample ? 'Kimberley, BC · Sample project' : p.areas.filter(area => area.kind === 'boundary').length + ' designated work areas';
  stats = areaStats(p.areas.filter(a => a.kind === 'boundary').map(a => a.polygon),
    p.areas.filter(a => a.kind === 'completed').map(a => a.polygon));
  $('#percent').innerHTML = Math.round(stats.percent) + '<span>%</span>';
  $('#progress-bar').value = stats.percent;
  for (const [key,value] of [['total',stats.total],['completed',stats.done],['remaining',stats.remaining]]) {
    const target = $('#area-' + key);
    target.textContent = state.units === 'acres' ? formatNumber.format(acres(value)) + ' ac' : areaText(value);
    target.title = state.units === 'acres' ? areaText(value) : formatNumber.format(acres(value)) + ' acres';
  }
  updateMapSummary();
  $('#units-toggle').textContent = state.units === 'acres' ? 'Show hectares' : 'Show acres';
  renderShapes();
  renderTrackDraft();
  updateGPS();
}
function renderShapes() {
  shapes.clearLayers();
  const p = project();
  const completion = edit?.kind === 'completed' && edit.id
    ? areaStats(stats.combined,p.areas.filter(area => area.kind === 'completed' && area.id !== edit.id).map(area => area.polygon)).completion
    : stats.completion;
  for (const geometry of completion) {
    L.polygon(geometry.map(ring => ring.map(pointOf)),{
      interactive:false,color:colors.completed,weight:2,fillOpacity:.35,fillColor:'#369948'
    }).addTo(shapes);
  }
  for (const area of [...p.areas].sort((a,b) => Number(a.kind === 'boundary') - Number(b.kind === 'boundary'))) {
    if (area.kind === 'completed' || edit?.id === area.id) continue;
    const style = {color:colors[area.kind],weight:area.kind === 'boundary' ? (area.id === selectedBoundary ? 5 : 4) : 2,
      className:area.kind === 'boundary' ? 'work-outline' : undefined,
      dashArray:area.kind === 'inprogress' ? '7 5' : undefined,
      fillOpacity:area.kind === 'boundary' ? .065 : .27,interactive:false};
    const outline = L.polygon(area.polygon.map(ring => ring.map(pointOf)),style).addTo(shapes);
    if (area.kind === 'boundary') {
      const point = p.sample && area.id === 'demo-work' ? [49.66135,-116.1491] : outline.getBounds().getNorthWest();
      const html = '<div class="map-label sample-label">' + escape(area.name) + '</div>';
      L.marker(point,{alt:'Edit ' + area.name,icon:L.divIcon({html,className:'',iconSize:[null,27],iconAnchor:[0,24]})})
        .on('click',() => { if (!edit && !activeMarkerDraft && !offlineSelection && !siteDialog.open) promptAreaEdit(area); })
        .addTo(shapes);
    }
  }
  for (const item of p.markers) {
    if (activeMarkerDraft?.id === item.id) continue;
    const marker = L.marker(pointOf(item.point),{alt:item.name,
      icon:L.divIcon({html:'<div class="map-poi' + (item.kind === 'Hazards' ? ' hazard' : '') + '">' + icon(markerIcons[item.kind] ?? 'pin') + '</div>',className:'',iconSize:[28,28],iconAnchor:[14,14]})});
    marker.bindTooltip(escape(item.name),{className:'map-label',direction:'right',offset:[13,0]})
      .on('click',() => { if (!edit && !activeMarkerDraft) showMarker(item.id); })
      .addTo(shapes);
  }
  for (const track of p.tracks.filter(t => t.visible)) {
    L.polyline(track.segments.map(line => line.map(pointOf)),{color:'#8cc9ff',weight:3,opacity:.86,interactive:false}).addTo(shapes);
  }
}

function showProjects() {
  showPanel('Projects',actionsHTML(button('New project','new-project','primary'),button('Import project','import-project'),button('Load sample','sample'))
    + state.projects.map(p => entry(p.name,p.id === state.active ? 'Active project' : 'Saved on this device',
      actionsHTML(button('Open','open-project','secondary',p.id),button('Rename','rename-project','secondary',p.id),
        button('Delete','ask-delete-project','danger',p.id)))).join(''));
}
function showAreas() {
  showPanel('Work areas',
    actionsHTML(button('Create new','create-area','primary'),button('Import file','import-areas'))
    + actionsHTML(button('In-progress area','draw-area','secondary','inprogress'),button('Exclusion / hazard','draw-area','secondary','hazard'))
    + (project().areas.length ? project().areas.map(a => entry(a.name,areaKinds[a.kind] + ' · ' + areaText(polygonArea(a.polygon)),
      actionsHTML(button('Show on map','zoom-area','secondary',a.id),button('Edit','edit-area','secondary',a.id),button('Delete','ask-delete-area','danger',a.id)))).join('')
      : hint('Draw, walk, or import a designated work boundary to start.')));
}
function namePanel(title,submit,value='',key='') {
  showPanel(title,'<label>Name<input id="name-field" maxlength="100" autocomplete="off" value="' + escape(value) + '"></label>'
    + actionsHTML(button('Save',submit,'primary',key),button('Cancel','dismiss')));
}
function readName() {
  const value = safeName($('#name-field')?.value ?? '');
  if (!value) throw Error('Enter a name first.');
  return value;
}

function startOutline(kind,item,walk=false) {
  if (edit || activeMarkerDraft) throw Error('Finish or cancel the current map edit first.');
  if (walk && state.draft && state.draft.status === 'active') throw Error('Pause or stop the GPS track before walking a boundary.');
  closePanel();
  edit = {id:item?.id,kind,name:item?.name ?? areaKinds[kind],rings:item ? dup(item.polygon).map(ring => ring.slice(0,-1)) : [[]],ring:0,walk};
  if (walk) requestGPS();
  renderDraft();
  renderShapes();
}

function renderDraft(keepVertices = false) {
  const banner = $('#map-banner');
  updateMapSummary();
  if (!edit && !activeMarkerDraft && !offlineSelection) {
    drafts.clearLayers();
    banner.hidden = true;
    return;
  }
  if (offlineSelection) {
    banner.hidden = false;
    banner.innerHTML = '<span>Pan and zoom to frame the offline area.</span>' + button('Use map view','use-offline-view','primary') + button('Cancel','cancel-offline-view');
    return;
  }
  if (!keepVertices) {
    drafts.clearLayers();
  } else if (edit.trace) {
    drafts.removeLayer(edit.trace);
  }
  banner.hidden = false;
  if (activeMarkerDraft) {
    const point = activeMarkerDraft.point;
    banner.innerHTML = '<span>Tap the map to set the marker location.</span>'
      + (point ? button('Continue','name-marker','primary') : '') + button('Cancel','cancel-edit');
    if (point) L.circleMarker(pointOf(point),{radius:8,color:'#fff',fillColor:'#f5d94d',fillOpacity:1,interactive:false}).addTo(drafts);
    return;
  }
  const points = edit.rings[edit.ring];
  banner.innerHTML = '<span>' + (edit.walk ? 'Walking boundary · ' + points.length + ' accurate points'
    : edit.id ? '<strong>Editing ' + escape(edit.name) + '</strong><br>Drag the ' + ({boundary:'yellow',completed:'green',inprogress:'orange',hazard:'red'}[edit.kind]) + ' dots to adjust this outline.'
      : points.length + (points.length === 1 ? ' point' : ' points') + ' · Tap corners in order. Finish closes the outline.') + '</span>'
    + '<span id="outline-error" class="map-message" role="alert" hidden></span>'
    + button('Finish','finish-outline','primary')
    + (edit.rings.length > 1 ? button('Next ring','next-ring') : '')
    + (edit.id && project().areas.length > 1 ? button('Switch area','choose-edit-area') : '')
    + button('Undo point','undo-point') + button('Cancel','cancel-edit');
  const rings = edit.rings.map(ring => ring.map(pointOf));
  const style = {interactive:false,color:colors[edit.kind],weight:3,fillOpacity:.18,dashArray:'5 4'};
  edit.trace = (rings[0].length >= 3 ? L.polygon(rings,style) : L.polyline(rings[0],style)).addTo(drafts);
  if (!keepVertices) for (const [index,point] of points.entries()) {
    const vertex = L.marker(pointOf(point),{
      draggable:!edit.walk,alt:'Vertex ' + (index + 1),
      icon:L.divIcon({className:'vertex vertex-' + edit.kind,iconSize:[20,20],iconAnchor:[10,10]})
    });
    vertex.on('drag',event => {
      const moved = event.target.getLatLng();
      points[index] = [moved.lng,moved.lat];
      renderDraft(true);
    });
    vertex.on('click',() => {
      if (!edit || edit.walk) return;
      showPanel('Boundary point ' + (index + 1),hint('Drag the point on the map or remove it from the outline.')
        + actionsHTML(button('Remove point','remove-point','danger',index),button('Keep point','dismiss')));
    });
    vertex.addTo(drafts);
  }
}
function cancelEdit() {
  edit = null;
  activeMarkerDraft = null;
  renderDraft();
  renderShapes();
  maybeStopGPS();
}
function promptAreaEdit(area) {
  showPanel('Edit ' + area.name + '?',hint(areaKinds[area.kind])
    + actionsHTML(button('Edit area','edit-area','primary',area.id),button('Cancel','dismiss')));
}
map.on('click',event => {
  const point = [event.latlng.lng,event.latlng.lat];
  if (activeMarkerDraft) {
    activeMarkerDraft.point = point;
    renderDraft();
  } else if (edit && !edit.walk) {
    const points = edit.rings[edit.ring];
    if (points.length >= 2000) { notify('This ring already has 2,000 points.'); return; }
    if (!points.length || !samePoint(points.at(-1),point)) points.push(point);
    renderDraft();
  } else {
    $('#sidebar').classList.remove('open');
    if (offlineSelection || siteDialog.open) return;
    const hits = project().areas.filter(area => boundaryStatus(point,[area.polygon]).inside
      && (area.kind !== 'completed' || boundaryStatus(point,stats.combined).inside));
    const colored = hits.filter(area => area.kind !== 'boundary');
    const choices = colored.length ? colored : hits;
    if (choices.length === 1) {
      promptAreaEdit(choices[0]);
    } else if (choices.length) {
      showPanel('Choose an area to edit',choices.map(area => entry(area.name,areaKinds[area.kind],
        button('Edit ' + area.name,'edit-area','secondary',area.id))).join(''));
    }
  }
});
map.on('moveend zoomend',updateCoverage);
window.addEventListener('online',applyLayer);
window.addEventListener('offline',applyLayer);

const fresh = () => gpsFix && Date.now() - gpsFix.timestamp < 15000;
const accurate = () => fresh() && gpsFix.accuracy <= 25;
const walking = () => edit?.walk && !edit.finished;

function requestGPS() {
  gpsRequested = true;
  if (watchId !== null) return;
  if (!navigator.geolocation) {
    gpsError = 'Location permission requires HTTPS and a GPS-capable device';
    updateGPS();
    return;
  }
  gpsError = '';
  watchId = navigator.geolocation.watchPosition(position => {
    const c = position.coords;
    gpsFix = {lat:c.latitude,lng:c.longitude,accuracy:c.accuracy,heading:c.heading,speed:c.speed,timestamp:position.timestamp};
    gpsError = '';
    if (centerOnFix && fresh()) {
      map.setView([gpsFix.lat,gpsFix.lng],Math.max(map.getZoom(),15));
      centerOnFix = false;
    }
    if (accurate()) collectFix();
    updateGPS();
  },error => {
    gpsError = error.code === 1 ? 'Location permission denied' : 'Waiting for a GPS fix';
    if (error.code === 1 && watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    updateGPS();
  },{enableHighAccuracy:true,maximumAge:0,timeout:12000});
  updateGPS();
}

function maybeStopGPS() {
  if (manuallyWatching || sharedName || walking() || state.draft?.status === 'active') return;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  gpsFix = null;
  gpsRequested = false;
  gpsError = '';
  centerOnFix = false;
  lastWarning = '';
  updateGPS();
}
function locate() {
  armSound();
  closePanel();
  manuallyWatching = true;
  centerOnFix = true;
  if (fresh()) {
    map.setView([gpsFix.lat,gpsFix.lng],Math.max(map.getZoom(),15));
    centerOnFix = false;
  }
  requestGPS();
}
function collectFix() {
  const {lng,lat,timestamp,accuracy} = gpsFix;
  if (walking()) {
    const points = edit.rings[0];
    const last = points.at(-1);
    if (points.length < 2000 && (!last || map.distance(pointOf(last),[lat,lng]) >= Math.max(3,accuracy * .4))) {
      points.push([lng,lat]);
      renderDraft();
    }
  }
  const track = state.draft;
  if (track?.status !== 'active' || timestamp <= lastStoredFix) return;
  lastStoredFix = timestamp;
  const current = track.segments.at(-1);
  const previous = current.at(-1);
  if (previous && timestamp - previous[2] > 30000) track.segments.push([]);
  else if (previous && (timestamp - previous[2] < 2800 || map.distance(pointOf(previous),[lat,lng]) < 3)) return;
  track.segments.at(-1).push([lng,lat,timestamp,accuracy]);
  renderTrackDraft();
  persist();
}
function renderTrackDraft() {
  tracking.clearLayers();
  if (state.draft?.projectId === state.active) {
    L.polyline(state.draft.segments.map(segment => segment.map(pointOf)),{
      color:'#64aaff',weight:4,dashArray:'6 5',interactive:false
    }).addTo(tracking);
  }
  document.querySelector('.toolbar [data-action="record"]').classList.toggle('active',state.draft?.status === 'active');
}
function armSound() {
  if (!state.settings.sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    soundContext ??= new Audio();
    soundContext.resume().catch(() => {});
  } catch { /* GPS remains available if the browser blocks audio. */ }
}
function warning(type) {
  if (state.settings.visual) notify(type === 'crossed' ? 'Boundary crossed · check ground markings' : 'Near the boundary · check ground markings',5000);
  if (state.settings.vibrate) navigator.vibrate?.([150,90,150]);
  if (state.settings.sound && soundContext?.state === 'running') {
    const source = soundContext.createOscillator();
    const volume = soundContext.createGain();
    source.frequency.value = 720;
    volume.gain.setValueAtTime(.10,soundContext.currentTime);
    volume.gain.exponentialRampToValueAtTime(.001,soundContext.currentTime + .32);
    source.connect(volume).connect(soundContext.destination);
    source.start();
    source.stop(soundContext.currentTime + .33);
  }
}
function updateGPS() {
  gpsLayers.clearLayers();
  const led = $('#gps-led');
  const name = $('#gps-state');
  const detail = $('#gps-detail');
  const coords = $('#coords');
  led.className = 'gps-led';
  name.textContent = gpsRequested ? 'Acquiring GPS' : 'GPS inactive';
  detail.textContent = gpsError || (gpsRequested ? 'Waiting for location' : 'Tap Locate me');
  const center = map.getCenter();
  coords.textContent = center.lat.toFixed(5) + ', ' + center.lng.toFixed(5) + ' · map center';
  if (!gpsFix) {
    if (gpsError) led.classList.add('bad');
    lastWarning = '';
    return;
  }
  const {lat,lng,accuracy,heading,speed} = gpsFix;
  const isFresh = fresh() && !gpsError;
  const reliable = isFresh && accurate();
  led.classList.add(reliable ? 'good' : 'bad');
  name.textContent = !isFresh ? 'GPS stale' : reliable ? 'GPS active' : 'GPS accuracy low';
  coords.textContent = lat.toFixed(5) + ', ' + lng.toFixed(5) + ' · GPS';
  detail.textContent = '±' + Math.round(accuracy) + ' m';
  if (gpsError) detail.textContent += ' · ' + gpsError;
  L.circle([lat,lng],{radius:accuracy,color:'#66acff',weight:1,fillOpacity:.15,opacity:isFresh ? .85 : .4,interactive:false}).addTo(gpsLayers);
  L.circleMarker([lat,lng],{radius:7,color:'white',weight:2,fillColor:'#418eff',fillOpacity:isFresh ? 1 : .55,interactive:false}).addTo(gpsLayers);
  if (reliable && Number.isFinite(heading) && speed >= 0.8) {
    const html = '<div class="gps-heading" style="transform:rotate(' + heading + 'deg)"><span style="display:block;transform:translateY(-17px)">▲</span></div>';
    L.marker([lat,lng],{interactive:false,keyboard:false,icon:L.divIcon({html,className:'',iconSize:[24,24]})}).addTo(gpsLayers);
  }
  if (!reliable || !stats.combined.length) { lastWarning = ''; return; }
  const status = boundaryStatus([lng,lat],stats.combined);
  const near = status.distance <= Math.max(20,accuracy);
  const uncertain = status.distance <= accuracy;
  detail.textContent += ' · ' + (uncertain ? 'Side uncertain' : status.inside ? 'Inside' : 'Outside')
    + ' · ' + Math.round(status.distance) + ' m to boundary';
  const side = status.inside ? 'inside' : 'outside';
  if (!uncertain && lastWarning && lastWarning.side && lastWarning.side !== side) warning('crossed');
  else if (near && !lastWarning?.near) warning('near');
  lastWarning = {near,side:uncertain ? lastWarning?.side : side};
}
setInterval(() => { if (gpsRequested && gpsFix && !fresh()) updateGPS(); },5000);
map.on('moveend',() => { if (!gpsFix) updateGPS(); });
document.addEventListener('visibilitychange',() => {
  if (!document.hidden) {
    updateGPS();
    if (crewSession) pulseCrew();
    if (state.draft?.status === 'active') notify('Tracking is foreground-only. Check your latest GPS fix.');
  }
});

function showTracks() {
  const recovery = state.draft;
  let controls = button('Start recording','start-track','primary');
  if (recovery) {
    const count = recovery.segments.reduce((sum,segment) => sum + segment.length,0);
    controls = '<p class="hint">' + escape(recovery.status === 'active' ? 'Recording' : recovery.status === 'paused' ? 'Paused' : 'Stopped') + ' · '
      + count + ' GPS points</p>'
      + actionsHTML(
        recovery.status === 'active' ? button('Pause','pause-track') : recovery.status === 'paused' ? button('Resume','resume-track','primary') : '',
        recovery.status !== 'stopped' ? button('Stop','stop-track') : button('Save track','name-track','primary'),
        button('Delete recording','ask-discard-track','danger'));
  }
  showPanel('GPS tracks',hint('Keep FireLine open and the screen unlocked. The phone may suspend GPS when locked or in the background.')
    + controls + (project().tracks.length ? project().tracks.map(track => entry(track.name,track.visible ? 'Visible on map' : 'Hidden',
      actionsHTML(button(track.visible ? 'Hide' : 'Show','toggle-track','secondary',track.id),
        button('Zoom','zoom-track','secondary',track.id),button('Delete','ask-delete-track','danger',track.id)))).join('') : hint('No saved tracks.')));
}
function showMarkers() {
  showPanel('Map markers',button('Place marker','add-marker','primary')
    + (project().markers.length ? project().markers.map(marker => entry(marker.name,marker.kind,
      actionsHTML(button('Open','marker','secondary',marker.id),button('Delete','ask-delete-marker','danger',marker.id)))).join('')
      : hint('Add equipment, access roads, hazards, or other points of interest.')));
}
function showMarker(key) {
  const marker = project().markers.find(item => item.id === key);
  showPanel(marker.name,hint(marker.kind) + actionsHTML(button('Edit','edit-marker','primary',key),
    button('Move','move-marker','secondary',key),button('Zoom','zoom-marker','secondary',key),
    button('Delete','ask-delete-marker','danger',key)));
}
function markerPanel(marker) {
  showPanel('Marker details','<label>Label<input id="name-field" maxlength="100" autocomplete="off" value="' + escape(marker.name)
    + '"></label><label>Type<select id="marker-kind">' + markerKinds.map(kind => option(kind,kind,marker.kind)).join('')
    + '</select></label>' + actionsHTML(button('Save marker','save-marker','primary',marker.id),button('Back','dismiss')));
}
function showLayers() {
  showPanel('Map layers',Object.entries(layers).map(([key,layer]) => entry(layer.name,
    key === 'satellite' ? 'Sentinel-2 imagery · 10 m source' : key === 'topo' ? 'Shaded relief and contours' : 'Roads and waterways',
    button(key === state.layer ? 'Active layer' : 'Show layer','set-layer',key === state.layer ? 'primary' : 'secondary',key))).join('')
    + button('Manage offline maps','offline'));
}
function showMenu() {
  showPanel('More options',actionsHTML(button('Projects','projects'),button('Map markers','markers'),button('GPS tracks','record'),button('Crew locations','crew'))
    + actionsHTML(button('Offline maps','offline'),button('Boundary alerts','settings'),button('Sharing and backups','sharing'))
    + actionsHTML(button('Field guide','guide'),button('Map data credits','credits'),button(manuallyWatching ? 'Turn GPS off' : 'Turn GPS on',manuallyWatching ? 'gps-off' : 'locate')));
}
function showCrew(invite = '') {
  if (!crewSession || (invite && invite !== crewSession.code)) {
    showPanel('Crew locations',hint(crewSession ? 'Joining this invite switches rooms and stops sharing in your current room.'
      : 'Join to view crew positions. Your phone shares its own location only after you tap Start sharing.')
      + '<label>Invite link or code<input id="crew-invite" autocomplete="off" spellcheck="false" value="' + escape(invite) + '"></label>'
      + actionsHTML(button('Join room','join-crew','primary'),crewSession ? button('Cancel','crew') : button('Create room','create-crew')));
    return;
  }
  showPanel('Crew locations',hint(sharedName ? 'Sharing as ' + sharedName + ' until ' + new Date(crewShareUntil).toLocaleTimeString([],{
    hour:'numeric',minute:'2-digit'
  }) + '. Keep FireLine open for updates.'
    : 'Viewing only. You can share your location with people who have this room’s invite link.')
    + (sharedName ? button('Stop sharing','stop-crew','danger')
      : '<label>Display name<input id="crew-name" maxlength="24" autocomplete="off"></label>'
        + '<label>Map icon<select id="crew-icon">' + Object.entries(crewIcons).map(([key,symbol]) =>
          option(key,symbol + ' ' + key[0].toUpperCase() + key.slice(1),crewIcon)).join('') + '</select></label>'
        + '<label>Stop sharing after<select id="crew-shift">' + crewShiftHours.map(hours =>
          option(String(hours),hours + (hours === 1 ? ' hour' : ' hours'),'8')).join('') + '</select></label>'
        + button('Start sharing','share-crew','primary'))
    + actionsHTML(button('Invite crew','invite-crew'),button('Leave room','leave-crew'))
    + hint('You’re in this room. Keep using the same invite. Location markers disappear when phones stop sending updates.'));
}

function startViewingCrew(session) {
  crewSession = session;
  crewOnline = true;
  crewPositions = [];
  clearInterval(crewTimer);
  crewTimer = setInterval(pulseCrew,10000);
  pulseCrew();
}

async function enterCrew(code) {
  if (crewJoining || crewStopping) return;
  if (!navigator.onLine) throw Error('Connect to the internet to join a crew room.');
  crewJoining = true;
  try {
    const session = await openCrew(code);
    await saveCrewInvite({code:session.code,writer:session.writer});
    if (crewSession) await stopCrew(false,false);
    startViewingCrew(session);
    showCrew();
  } finally {
    crewJoining = false;
  }
}

function drawCrew() {
  crewLayers.clearLayers();
  const status = $('#crew-status');
  status.hidden = !crewSession;
  if (!crewSession) return;
  const now = Date.now();
  const visible = crewPositions.filter(person => now - person.updated < 75000);
  status.textContent = navigator.onLine && crewOnline
    ? (sharedName ? 'Crew · sharing on' : 'Crew · viewing only') + ' · ' + visible.length + ' visible'
    : 'Crew · relay disconnected';
  for (const person of visible) {
    const age = Math.max(0,Math.round((now - person.updated) / 1000));
    const stale = age >= 30;
    const text = person.name + (stale ? ' · last seen ' + age + 's ago' : ' · ±' + Math.round(person.accuracy) + ' m');
    L.marker([person.lat,person.lng],{
      interactive:false,keyboard:false,
      icon:L.divIcon({className:stale ? 'crew-symbol crew-symbol-stale' : 'crew-symbol',
        html:crewIcons[person.icon],iconSize:[24,24],iconAnchor:[12,12]})
    }).bindTooltip(escape(text),{permanent:true,direction:'right',offset:[13,0],className:'map-label'}).addTo(crewLayers);
  }
}

function expireCrewShare() {
  if (!sharedName || Date.now() < crewShareUntil) return false;
  const viewingCrewPanel = siteDialog.open && Boolean($('#panel-body [data-action="stop-crew"]'));
  stopCrew(false,viewingCrewPanel).catch(report);
  notify('Shift sharing ended. You can reuse the same invite.');
  return true;
}

function pulseCrew() {
  if (expireCrewShare()) return;
  drawCrew();
  const session = crewSession;
  if (!session || crewRequest || crewStopping || !navigator.onLine || document.hidden) return;
  crewRequest = (async () => {
    let fix = fresh() && !gpsError ? gpsFix : null;
    if (sharedName && !fix && watchId !== null) {
      const result = await new Promise(resolve =>
        navigator.geolocation.getCurrentPosition(resolve,() => resolve(null),
          {enableHighAccuracy:true,maximumAge:0,timeout:6000}));
      if (result) fix = {lat:result.coords.latitude,lng:result.coords.longitude,
        accuracy:result.coords.accuracy,timestamp:result.timestamp};
    }
    if (crewSession !== session || document.hidden || crewStopping || expireCrewShare()) return;
    const position = sharedName && fix && fix.accuracy <= 100 && Date.now() - fix.timestamp < 15000
      ? {name:sharedName,icon:crewIcon,lat:fix.lat,lng:fix.lng,accuracy:fix.accuracy,fixAge:(Date.now()-fix.timestamp)/1000} : null;
    const positions = await exchangeCrew(session,{position});
    if (crewSession !== session) return;
    crewOnline = true;
    crewPositions = positions;
  })().catch(() => { crewOnline = false; }).finally(() => { crewRequest = undefined; drawCrew(); });
}

async function stopCrew(leave = false,show = true) {
  const session = crewSession;
  const wasSharing = Boolean(sharedName);
  if (crewStopping) return;
  crewStopping = wasSharing || leave;
  sharedName = '';
  crewShareUntil = 0;
  clearTimeout(crewShareTimer);
  if (leave) {
    try {
      await removeCrewInvite();
    } catch {
      crewStopping = false;
      maybeStopGPS();
      drawCrew();
      throw Error('Could not forget the room on this device. Try Leave room again.');
    }
    crewSession = undefined;
    crewPositions = [];
    clearInterval(crewTimer);
  }
  maybeStopGPS();
  drawCrew();
  if (show) showCrew();
  if (wasSharing || leave) {
    await crewRequest;
    if (navigator.onLine) {
      try { await exchangeCrew(session,{remove:true}); }
      catch { notify('Sharing stopped. Your last position will expire shortly.'); }
    }
  }
  crewStopping = false;
}

function showCrewInvite() {
  const url = new URL('./',location.href);
  url.hash = 'crew=' + crewSession.code;
  showPanel('Invite crew',hint('Anyone with this link can view this room’s shared locations. Share it only with your crew.')
    + '<label>Private invite link<input id="crew-link" readonly value="' + escape(url.href) + '"></label>'
    + actionsHTML(button('Copy invite','copy-crew','primary'),button('Back','crew')));
}

function showSettings() {
  const names = {visual:'Visual warning',sound:'Sound warning',vibrate:'Vibration (where supported)'};
  showPanel('Boundary alerts',hint('FireLine warns within 20 m or the estimated GPS accuracy radius, whichever is larger. GPS guidance supplements officially established and physically marked cutting boundaries.')
    + Object.keys(names).map(key => '<label class="toggle"><input type="checkbox" id="setting-' + key + '" '
      + (state.settings[key] ? 'checked' : '') + '> ' + names[key] + '</label>').join('')
    + actionsHTML(button('Save settings','save-settings','primary'),button('Clear GPS fix','gps-off')));
}

async function importProjectFile(file, mergeAreas = false) {
  if (file.size > 30_000_000) throw Error('Project files are limited to 30 MB.');
  const title = file.name.replace(/\.[^.]+$/,'').slice(0,100);
  const content = await file.text();
  let loaded;
  if (/\.kml$/i.test(file.name) || content.trimStart().startsWith('<')) loaded = fromKML(content,title);
  else {
    const data = JSON.parse(content);
    if (data.format === 'fireline-project' && data.version === 1) loaded = validateProject(data.project);
    else loaded = fromGeoJSON(data,title);
  }
  if (mergeAreas) {
    if (!loaded.areas.length) throw Error('No polygon boundaries were found.');
    const target = project();
    areaStats([...target.areas,...loaded.areas].filter(a => a.kind === 'boundary').map(a => a.polygon),[]);
    target.areas.push(...loaded.areas);
  } else {
    requireNoDraft();
    areaStats(loaded.areas.filter(a => a.kind === 'boundary').map(a => a.polygon),loaded.areas.filter(a => a.kind === 'completed').map(a => a.polygon));
    state.projects.push(loaded);
    state.active = loaded.id;
  }
  await persist();
  closePanel();
  updateProject();
  fitProject();
  notify(mergeAreas ? 'Work areas imported' : 'Project imported');
}
function fileName() {
  return project().name.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'').toLowerCase() || 'fireline-project';
}
function output(content,name,type,share=false) {
  const file = new File([content],name,{type});
  if (share && navigator.canShare?.({files:[file]})) {
    return navigator.share({files:[file],title:project().name}).catch(error => {
      if (error.name !== 'AbortError') throw error;
    });
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
  notify(share ? 'File downloaded. Share it from Files or Downloads.' : 'File prepared for download');
}
function showSharing() {
  showPanel('Sharing and backups',hint('The FireLine project file preserves areas, markers, GPS samples, and track visibility.')
    + actionsHTML(button('Share project','share-project','primary'),button('Download project','export-project'),button('Import project','import-project'))
    + actionsHTML(button('Export KML','export-kml'),button('Export GeoJSON','export-geojson'))
    + '<h3>All projects</h3>' + hint('Backups include projects and alert settings. Offline maps are managed separately.')
    + actionsHTML(button('Back up all','backup'),button('Restore backup','choose-restore')));
}
let restoreCandidate;
async function readBackup(file) {
  requireNoDraft();
  if (file.size > 30_000_000) throw Error('Backup files are limited to 30 MB.');
  const backup = JSON.parse(await file.text());
  if (backup.format !== 'fireline-backup' || backup.version !== 1 || !Array.isArray(backup.projects)) throw Error('Invalid FireLine backup.');
  if (!backup.projects.length) throw Error('No projects found in the backup.');
  const projects = backup.projects.map(p => validateProject(p,true));
  const keys = new Set(projects.map(p => p.id));
  if (keys.size !== projects.length || projects.some(p => [p.areas,p.markers,p.tracks].some(list => new Set(list.map(item => item.id)).size !== list.length))) {
    throw Error('The backup contains duplicate project or feature IDs.');
  }
  for (const p of projects) areaStats(p.areas.filter(a => a.kind === 'boundary').map(a => a.polygon),p.areas.filter(a => a.kind === 'completed').map(a => a.polygon));
  restoreCandidate = {...defaultState(),projects,active:keys.has(backup.active) ? backup.active : projects[0].id,
    units:backup.units === 'acres' ? 'acres' : 'ha'};
  for (const key of Object.keys(restoreCandidate.settings)) {
    if (typeof backup.settings?.[key] === 'boolean') restoreCandidate.settings[key] = backup.settings[key];
  }
  if (Object.hasOwn(layers,backup.layer)) restoreCandidate.layer = backup.layer;
  confirmPanel('Restore ' + projects.length + ' projects from this file? This replaces all projects currently saved on this device.','restore-backup','','Replace projects');
}
function requireNoDraft() {
  if (edit || activeMarkerDraft || offlineSelection) throw Error('Finish or cancel the active map edit.');
  if (state.draft) throw Error('Save or delete the current GPS recording first.');
}

function showOffline() {
  showPanel('Offline maps',
    hint('Save a selected Kimberley area before losing service. Dashed outlines show the extent of saved maps on the selected layer.')
    + hint(navigator.serviceWorker?.controller ? 'Offline startup ready.' : 'Offline startup is still preparing. Check again before heading out.')
    + actionsHTML(button('Select map area','select-offline','primary'),button('Save full region','full-offline'),button('Import raster ZIP','tile-options'))
    + (savedMaps.length ? savedMaps.map(entryItem => entry(entryItem.name,layers[entryItem.layer].name + ' · '
      + (entryItem.type === 'image' ? detailLevels[entryItem.detail].name : 'XYZ package') + ' · ' + megabytes(entryItem.bytes),
      actionsHTML(button('View','zoom-offline','secondary',entryItem.id),button('Delete','ask-delete-map','danger',entryItem.id)))).join('')
      : hint('No maps saved for offline use.')));
}
let downloadBounds;
function prepareDownload(bounds) {
  downloadBounds = bounds;
  showPanel('Download offline map','<label>Name<input id="offline-name" value="Kimberley field map" maxlength="100"></label>'
    + '<label>Map layer<select id="offline-layer">' + Object.entries(layers).map(([key,layer]) => option(key,layer.name,state.layer)).join('')
    + '</select></label><label>Detail<select id="offline-detail">' + Object.entries(detailLevels).map(([key,item]) => option(key,item.name,'native')).join('')
    + '</select></label><p id="size-estimate" class="hint"></p>'
    + actionsHTML(button('Save offline map','download-map','primary'),button('Cancel','dismiss')));
  updateEstimate();
}
function updateEstimate() {
  const output = $('#size-estimate');
  if (!output) return;
  const size = cropDimensions(downloadBounds,$('#offline-detail').value);
  output.textContent = size ? 'Estimated saved size ' + megabytes(Math.round(size.width * size.height * .24)) + ' · '
    + size.width + ' × ' + size.height + ' pixels. FireLine fetches the source layer before saving this crop.'
    : 'This view is outside the regional coverage. Import a raster ZIP to cover this area.';
  siteDialog.querySelector('[data-action="download-map"]').disabled = !size || mapBusy;
}
function showTileOptions() {
  showPanel('Import offline tile ZIP',
    hint('Choose a licensed raster XYZ package with z/x/y files (PNG, JPEG, or WebP). Use Web Mercator and include required source attribution.')
    + '<label>Map layer<select id="offline-layer">' + Object.entries(layers).map(([key,layer]) => option(key,layer.name,state.layer)).join('')
    + '</select></label><label>Attribution<input id="map-credit" placeholder="Source and required attribution" maxlength="120"></label>'
    + actionsHTML(button('Choose ZIP file','import-map','primary'),button('Cancel','dismiss')));
}
async function downloadMap() {
  if (mapBusy) return;
  if (!navigator.onLine) throw Error('Connect before downloading a new map.');
  const name = safeName($('#offline-name').value) || 'Kimberley field map';
  const layer = $('#offline-layer').value;
  const detail = $('#offline-detail').value;
  mapBusy = true;
  updateEstimate();
  try {
    const pkg = await createCrop(downloadBounds,layer,detail,name);
    await putMap(pkg);
    savedMaps.push(pkg);
    navigator.storage?.persist?.().catch(() => {});
    state.layer = pkg.layer;
    applyLayer();
    await persist();
    showOffline();
    notify('Map saved for offline use');
  } finally {
    mapBusy = false;
    updateEstimate();
  }
}

const mutations = {
  legend:() => showPanel('Map legend','<div class="map-legend-dialog">'
    + Array.from(document.querySelectorAll('.sidebar .legend > div'),item => item.outerHTML).join('')
    + '</div>'),
  crew:() => showCrew(),
  'create-crew':() => enterCrew(newInvite()),
  'join-crew':() => enterCrew($('#crew-invite').value),
  'invite-crew':showCrewInvite,
  'copy-crew':async () => {
    const field = $('#crew-link');
    field.select();
    await navigator.clipboard.writeText(field.value);
    showPanel('Invite copied',hint('Paste the private link into a message to your crew.') + button('Back','crew'));
  },
  'share-crew':() => {
    if (crewStopping) throw Error('Wait a moment for the previous sharing session to stop.');
    const name = $('#crew-name').value.trim();
    if (!name) throw Error('Enter your display name first.');
    const shiftHours = Number($('#crew-shift').value);
    if (!crewShiftHours.includes(shiftHours)) throw Error('Choose how long to share your location.');
    sharedName = name.slice(0,24);
    const duration = shiftHours * 3600000;
    crewShareUntil = Date.now() + duration;
    crewShareTimer = setTimeout(expireCrewShare,duration);
    crewIcon = $('#crew-icon').value;
    requestGPS();
    closePanel();
    pulseCrew();
  },
  'stop-crew':() => stopCrew(),
  'leave-crew':() => stopCrew(true),

  projects:showProjects, areas:showAreas, layers:showLayers, menu:showMenu, markers:showMarkers,
  record:showTracks, offline:showOffline, sharing:showSharing, settings:showSettings, locate,
  dismiss:closePanel,
  sidebar:() => $('#sidebar').classList.toggle('open'),
  'toggle-units':async () => {
    state.units = state.units === 'acres' ? 'ha' : 'acres';
    updateProject();
    await persist();
  },
  progress:(_, trigger) => {
    const section = $('#statistics');
    section.hidden = !section.hidden;
    trigger.setAttribute('aria-expanded',String(!section.hidden));
  },
  north:() => notify('North is up'),
  'zoom-in':() => map.zoomIn(),
  'zoom-out':() => map.zoomOut(),
  'new-project':() => { requireNoDraft(); namePanel('New project','save-new-project'); },
  'save-new-project':async () => {
    requireNoDraft();
    const item = newProject(readName());
    state.projects.push(item);
    await activate(item.id);
    notify('Project created');
  },
  'open-project':activate,
  'rename-project':key => namePanel('Rename project','save-project-name',state.projects.find(p => p.id === key).name,key),
  'save-project-name':async key => {
    state.projects.find(p => p.id === key).name = readName();
    await persist();
    updateProject();
    showProjects();
  },
  sample:async () => {
    requireNoDraft();
    const sample = validateProject(sampleProject);
    state.projects.push(sample);
    await activate(sample.id);
    notify('Sample project added');
  },
  'ask-delete-project':key => confirmPanel('Permanently delete this project and its areas, markers, and tracks?','delete-project',key),
  'delete-project':async key => {
    requireNoDraft();
    state.projects = state.projects.filter(p => p.id !== key);
    if (!state.projects.length) state.projects.push(newProject('Untitled project'));
    if (state.active === key) await activate(state.projects[0].id);
    else { await persist(); showProjects(); }
    notify('Project deleted');
  },
  'create-area':() => showPanel('Create new work area',
    actionsHTML(button('Plot on map','draw-area','primary','boundary'),button('Walk perimeter','walk-area'))
    + button('Back to work areas','areas')),
  'draw-area':key => startOutline(key),
  'walk-area':() => showPanel('Walk the perimeter',hint('Start at a known corner and follow the physically marked boundary. Keep the app open and the screen unlocked. FireLine records only fixes within 25 m estimated accuracy.')
    + actionsHTML(button('Start walking','start-walk','primary'),button('Back','create-area'))),
  'start-walk':() => { armSound(); startOutline('boundary',null,true); },
  'complete':() => {
    if (!stats.combined.length) { showAreas(); notify('Add a designated work boundary first.'); }
    else startOutline('completed');
  },
  'edit-area':editSavedArea,
  'choose-edit-area':() => {
    const otherAreas = project().areas.filter(area => area.id !== edit.id);
    showPanel('Switch area',hint('Choose the outline you want to edit.')
      + otherAreas.map(area => entry(area.name,areaKinds[area.kind],
        button('Edit ' + area.name,'switch-edit-area','secondary',area.id))).join(''));
  },
  'switch-edit-area':key => {
    const saved = project().areas.find(area => area.id === edit.id);
    const original = saved.polygon.map(ring => ring.slice(0,-1));
    if (JSON.stringify(edit.rings) !== JSON.stringify(original)) {
      confirmPanel('Switch areas and discard the unsaved changes to ' + edit.name + '?',
        'confirm-switch-edit',key,'Discard and switch');
      return;
    }
    switchEditedArea(key);
  },
  'confirm-switch-edit':switchEditedArea,
  'zoom-area':key => {
    const area = project().areas.find(a => a.id === key);
    selectedBoundary = area.kind === 'boundary' ? area.id : undefined;
    closePanel();
    updateMapSummary();
    renderShapes();
    fitWorkBounds(area.polygon[0].map(pointOf));
  },
  'ask-delete-area':key => confirmPanel('Permanently delete this outline?','delete-area',key),
  'delete-area':key => deleteItem('areas',key,showAreas),
  'cancel-edit':cancelEdit,
  'undo-point':() => { if (edit) edit.rings[edit.ring].pop(); renderDraft(); },
  'remove-point':key => { edit.rings[edit.ring].splice(Number(key),1); closePanel(); renderDraft(); },
  'next-ring':() => { edit.ring = (edit.ring + 1) % edit.rings.length; renderDraft(); },
  'finish-outline':async () => {
    let polygon;
    try {
      if (edit.rings[edit.ring].length < 3) throw Error('Add at least three points before tapping Finish.');
      polygon = validatePolygon(edit.rings);
      if (edit.kind === 'completed' && !areaStats(stats.combined,[polygon]).done) {
        throw Error('Move your outline so it overlaps the yellow work area.');
      }
    } catch (error) {
      report(error);
      return;
    }
    if (edit.kind === 'completed' && !edit.id) {
      const count = project().areas.filter(area => area.kind === 'completed').length;
      await saveOutline('Completed area ' + (count + 1),'completed',polygon);
      return;
    }
    const estimate = polygonArea(polygon);
    edit.finished = true;
    maybeStopGPS();
    showPanel(edit.id ? 'Save area changes' : edit.kind === 'completed' ? 'Save completed area' : 'Save area','<label>Name<input id="name-field" maxlength="100" value="' + escape(edit.name)
      + '"></label><label>Type<select id="area-kind">' + Object.entries(areaKinds).map(([kind,label]) => option(kind,label,edit.kind)).join('')
      + '</select></label>' + hint('Area estimate · ' + areaText(estimate) + ' · '
        + formatNumber.format(acres(estimate)) + ' acres')
      + actionsHTML(button('Save area','save-outline','primary'),button('Back to map','back-to-outline')));
  },
  'back-to-outline':() => { closePanel(); edit.finished = false; if (edit.walk) requestGPS(); },
  'save-outline':() => saveOutline(readName(),$('#area-kind').value,validatePolygon(edit.rings)),
  'import-areas':() => pickFile('.kml,.geojson,.json',file => importProjectFile(file,true)),
  'import-project':() => { requireNoDraft(); pickFile('.kml,.geojson,.json,.fireline',importProjectFile); },
  'add-marker':() => beginMarker(),
  'marker':showMarker,
  'edit-marker':key => markerPanel(project().markers.find(m => m.id === key)),
  'move-marker':key => beginMarker(project().markers.find(m => m.id === key)),
  'name-marker':() => markerPanel(activeMarkerDraft),
  'save-marker':async key => {
    const old = activeMarkerDraft ?? project().markers.find(m => m.id === key);
    const marker = {id:old.id,name:readName(),kind:$('#marker-kind').value,point:old.point};
    project().markers = [...project().markers.filter(m => m.id !== marker.id),marker];
    await persist();
    closePanel();
    cancelEdit();
    updateProject();
    notify('Marker saved');
  },
  'zoom-marker':key => { closePanel(); map.setView(pointOf(project().markers.find(m => m.id === key).point),16); },
  'ask-delete-marker':key => confirmPanel('Permanently delete this map marker?','delete-marker',key),
  'delete-marker':key => deleteItem('markers',key,showMarkers),
  'start-track':async () => {
    if (edit?.walk) throw Error('Finish the perimeter walk before starting a GPS track.');
    armSound();
    state.draft = {projectId:state.active,status:'active',segments:[[]]};
    lastStoredFix = 0;
    await persist();
    closePanel();
    requestGPS();
    if (accurate() && !gpsError) collectFix();
    renderTrackDraft();
    notify('Recording GPS · keep FireLine in the foreground',4800);
  },
  'pause-track':() => trackState('paused'),
  'resume-track':async () => {
    if (walking()) throw Error('Finish the perimeter walk before resuming this GPS track.');
    armSound();
    state.draft.segments.push([]);
    await trackState('active');
  },
  'stop-track':() => trackState('stopped'),
  'name-track':() => {
    if (!state.draft.segments.some(segment => segment.length >= 2)) throw Error('Record at least two points in a continuous segment before saving.');
    namePanel('Save GPS track','save-track','GPS track ' + new Date().toLocaleDateString());
  },
  'save-track':async () => {
    const name = readName();
    const segments = state.draft.segments.filter(s => s.length);
    project().tracks.push({id:id(),name,segments,visible:true});
    state.draft = null;
    await persist();
    updateProject();
    showTracks();
    notify('Track saved');
  },
  'ask-discard-track':() => confirmPanel('Permanently delete the unfinished GPS recording?','discard-track'),
  'discard-track':async () => {
    state.draft = null;
    await persist();
    maybeStopGPS();
    renderTrackDraft();
    showTracks();
  },
  'toggle-track':async key => {
    const track = project().tracks.find(t => t.id === key);
    track.visible = !track.visible;
    await persist();
    updateProject();
    showTracks();
  },
  'zoom-track':key => {
    const track = project().tracks.find(t => t.id === key);
    closePanel();
    map.fitBounds(track.segments.flat().map(pointOf),{padding:[45,65],maxZoom:17});
  },
  'ask-delete-track':key => confirmPanel('Permanently delete this saved GPS track?','delete-track',key),
  'delete-track':key => deleteItem('tracks',key,showTracks),
  'gps-off':() => {
    manuallyWatching = false;
    maybeStopGPS();
    closePanel();
    notify(walking() || state.draft?.status === 'active' ? 'GPS remains on while recording' : 'GPS turned off');
  },
  'save-settings':async () => {
    for (const key of Object.keys(state.settings)) state.settings[key] = $('#setting-' + key).checked;
    armSound();
    await persist();
    closePanel();
    notify('Boundary alert settings saved');
  },
  'set-layer':async key => {
    state.layer = key;
    applyLayer();
    closePanel();
    await persist();
  },
  'select-offline':() => {
    if (edit || activeMarkerDraft) throw Error('Finish the active map edit first.');
    offlineSelection = true;
    closePanel();
    renderDraft();
  },
  'cancel-offline-view':() => { offlineSelection = false; renderDraft(); },
  'use-offline-view':() => { offlineSelection = false; renderDraft(); prepareDownload(mapBounds(map.getBounds())); },
  'full-offline':() => prepareDownload(region),
  'download-map':downloadMap,
  'tile-options':showTileOptions,
  'import-map':() => {
    const layer = $('#offline-layer').value;
    const credit = safeName($('#map-credit').value);
    if (!credit) throw Error('Enter the map source and required attribution.');
    pickFile('.zip,application/zip',async file => {
      if (mapBusy) throw Error('Another map operation is in progress.');
      mapBusy = true;
      try {
        const item = await importTiles(file,layer,credit);
        await putMap(item);
        savedMaps.push(item);
        state.layer = layer;
        await persist();
        applyLayer();
        map.fitBounds(corners(item.bounds),{maxZoom:item.maxZoom});
        showOffline();
        notify('Offline tile package imported');
      } finally { mapBusy = false; }
    });
  },
  'zoom-offline':async key => {
    const item = savedMaps.find(entry => entry.id === key);
    state.layer = item.layer;
    applyLayer();
    closePanel();
    map.fitBounds(corners(item.bounds),{padding:[25,65],maxZoom:item.type === 'tiles' ? item.maxZoom : 16});
    await persist();
  },
  'ask-delete-map':key => confirmPanel('Remove this downloaded map from local storage?','delete-map',key),
  'delete-map':async key => {
    await removeMap(key);
    savedMaps = savedMaps.filter(item => item.id !== key);
    applyLayer();
    showOffline();
    notify('Offline map removed');
  },
  'share-project':() => exportFull(true),
  'export-project':() => exportFull(false),
  'export-kml':() => output(asKML(project()),fileName()+'.kml','application/vnd.google-earth.kml+xml'),
  'export-geojson':() => output(JSON.stringify(asGeoJSON(project()),null,2),fileName()+'.geojson','application/geo+json'),
  backup:() => {
    if (state.draft) throw Error('Save the current GPS recording before backing up projects.');
    return output(JSON.stringify({format:'fireline-backup',version:1,projects:state.projects,active:state.active,
      settings:state.settings,layer:state.layer,units:state.units},null,2),'fireline-backup.json','application/json');
  },
  'choose-restore':() => { requireNoDraft(); pickFile('.json',readBackup); },
  'restore-backup':async () => {
    requireNoDraft();
    const candidate = restoreCandidate;
    await saveQueue;
    await saveState(candidate);
    state = candidate;
    restoreCandidate = null;
    closePanel();
    lastWarning = '';
    applyLayer();
    updateProject();
    fitProject();
    notify('Backup restored');
  },
  credits:() => showPanel('Map data credits',
    hint('Contains modified Copernicus Sentinel data (2025).')
    + hint('Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.')
    + hint('The organisations in charge of the Copernicus programme by law or by delegation do not incur any liability for any use of the Copernicus WorldDEM-30.')
    + hint('Street and topographic roads and waterways © OpenStreetMap contributors. Place names and locations from the Canadian Geographical Names Database and BC Geographical Names Office.')
    + '<p><a href="./imagery/osm-lines.geojson" download>Download OpenStreetMap data extract (ODbL)</a></p>'),
  guide:() => showPanel('Field guide','<article class="field-guide">' + fieldGuide + '</article>'
    + actionsHTML(button('Close guide','dismiss')))
};

function editSavedArea(key) {
  const area = project().areas.find(item => item.id === key);
  startOutline(area.kind,area);
  const {height} = $('#map-banner').getBoundingClientRect();
  const {y} = map.getSize();
  map.fitBounds(area.polygon[0].map(pointOf),{
    paddingTopLeft:[25,Math.min(y * .47,height + 85)],
    paddingBottomRight:[35,Math.min(y * .24,125)],
    maxZoom:18,animate:false
  });
}
function switchEditedArea(key) {
  cancelEdit();
  editSavedArea(key);
}

async function saveOutline(name,kind,polygon) {
  const active = project();
  const previous = active.areas;
  const item = {id:edit.id ?? id(),name,kind,polygon};
  const areas = [...previous.filter(area => area.id !== item.id),item];
  const next = areaStats(areas.filter(area => area.kind === 'boundary').map(area => area.polygon),
    areas.filter(area => area.kind === 'completed').map(area => area.polygon));
  if (kind === 'completed' && !areaStats(next.combined,[polygon]).done) {
    throw Error('The completed outline must overlap a designated work area.');
  }
  const alreadyCompleted = kind === 'completed' && !edit.id && next.done - stats.done < 0.1;
  edit.saving = true;
  active.areas = areas;
  try {
    await persist();
  } catch {
    active.areas = previous;
    edit.saving = false;
    throw Error('Could not save the area on this device. Your outline is still on the map.');
  }
  closePanel();
  cancelEdit();
  updateProject();
  notify(alreadyCompleted ? 'Saved · the overlap was already marked complete'
    : kind === 'completed' ? 'Completed area saved' : 'Area saved');
}

async function activate(key) {
  requireNoDraft();
  if (!state.projects.some(p => p.id === key)) return;
  state.active = key;
  selectedBoundary = undefined;
  await persist();
  closePanel();
  lastWarning = '';
  updateProject();
  fitProject();
}
async function deleteItem(type,key,after) {
  project()[type] = project()[type].filter(item => item.id !== key);
  if (edit?.id === key || activeMarkerDraft?.id === key) cancelEdit();
  await persist();
  updateProject();
  after();
}
function beginMarker(item) {
  if (edit || activeMarkerDraft) throw Error('Finish or cancel the active map edit first.');
  if (offlineSelection) throw Error('Finish the offline area selection first.');
  activeMarkerDraft = item ? dup(item) : {id:id(),name:'',kind:'Other',point:null};
  closePanel();
  renderDraft();
  renderShapes();
}
async function trackState(status) {
  state.draft.status = status;
  await persist();
  if (status === 'active') {
    closePanel();
    requestGPS();
  } else {
    maybeStopGPS();
    showTracks();
  }
  renderTrackDraft();
}
function exportFull(share) {
  const file = JSON.stringify({format:'fireline-project',version:1,project:project()},null,2);
  return output(file,fileName()+'.fireline.json','application/json',share);
}

const whileEditing = new Set(['legend','zoom-in','zoom-out','north','locate','finish-outline','back-to-outline','save-outline','undo-point',
  'cancel-edit','remove-point','next-ring','choose-edit-area','switch-edit-area','confirm-switch-edit','dismiss','name-marker','save-marker','cancel-offline-view','use-offline-view','sidebar']);
document.addEventListener('click',event => {
  const trigger = event.target.closest('[data-action]');
  if (!trigger || !initialized || trigger.disabled || edit?.saving) return;
  const action = trigger.dataset.action;
  if ((edit || activeMarkerDraft || offlineSelection) && !whileEditing.has(action)) {
    report(Error('Finish or cancel the current map action first.'));
    return;
  }
  if (storageFailed && !['guide','legend','dismiss','sharing','export-project','export-kml','export-geojson','share-project','backup'].includes(action)) {
    report(Error('Local storage is unavailable. Open FireLine outside private browsing or allow site storage.'));
    return;
  }
  Promise.resolve().then(() => {
    $('#panel-body .panel-error')?.remove();
    return mutations[action]?.(trigger.dataset.key,trigger);
  }).catch(report);
});
document.addEventListener('change',event => {
  if (event.target.id === 'offline-detail' || event.target.id === 'offline-layer') updateEstimate();
});
siteDialog.addEventListener('close',() => {
  if (edit?.walk && edit.finished) {
    edit.finished = false;
    requestGPS();
  }
});
siteDialog.addEventListener('click',event => {
  if (event.target === siteDialog) {
    const box = siteDialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closePanel();
  }
});

async function initialize() {
  map.setView([49.6556,-116.148],map.getSize().x < 550 ? 14.4 : 15);
  try {
    [state,savedMaps] = await Promise.all([loadState().then(result => result ?? defaultState()),loadMaps()]);
    if (state.draft?.status === 'active') state.draft.status = 'paused';
    await persist();
  } catch (error) {
    storageFailed = true;
    notify('Local storage unavailable. Project changes are disabled.',6500);
  }
  fitProject();
  applyLayer();
  updateProject();
  try {
    const savedInvite = await loadCrewInvite();
    if (savedInvite) {
      const session = await openCrew(savedInvite.code);
      if (/^[a-f0-9]{64}$/.test(savedInvite.writer)) session.writer = savedInvite.writer;
      startViewingCrew(session);
    }
  } catch {
    notify('Could not reopen the saved crew room. Paste your invite under Crew locations.',6000);
  }
  initialized = true;
  if (location.hash.startsWith('#crew=')) {
    const invite = location.hash.slice(6);
    history.replaceState(null,'',location.pathname + location.search);
    showCrew(invite);
  }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js?v=14',{updateViaCache:'none'}).catch(() =>
      notify('Offline startup is unavailable here. Use an HTTPS host.',5500));
  }
}

initialize().catch(report);

export const crewIcons = {circle:'●',triangle:'▲',square:'■',diamond:'◆'};
const encode = new TextEncoder();
const decode = new TextDecoder();
const hex = bytes => Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('');
const bytes = n => crypto.getRandomValues(new Uint8Array(n));
const base64 = input => btoa(String.fromCharCode(...input)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const unbase64 = input => Uint8Array.from(atob(input.replaceAll('-','+').replaceAll('_','/')),ch => ch.charCodeAt(0));
const webKey = key => crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt']);

export const newInvite = () => base64(bytes(32));
export function readInvite(value) {
  const code = String(value ?? '').trim().split('#crew=').at(-1);
  if (!/^[A-Za-z0-9_-]{43}$/.test(code) || base64(unbase64(code)) !== code) throw Error('Enter a valid FireLine crew invite link.');
  return code;
}

export async function openCrew(value) {
  const code = readInvite(value);
  const raw = unbase64(code);
  const room = hex(await crypto.subtle.digest('SHA-256',encode.encode('FireLine crew room ' + code)));
  return {code,room,key:await webKey(raw),writer:hex(bytes(32))};
}

export async function sealPosition(session,position) {
  const iv = bytes(12);
  const body = await crypto.subtle.encrypt({name:'AES-GCM',iv},session.key,encode.encode(JSON.stringify(position)));
  return base64(new Uint8Array([...iv,...new Uint8Array(body)]));
}

export async function readPositions(session,rows) {
  const positions = await Promise.all(rows.map(async row => {
    try {
      if (!/^[a-f0-9]{64}$/.test(row.member) || !Number.isFinite(row.age) || row.age >= 75) return null;
      const data = unbase64(row.payload);
      const content = await crypto.subtle.decrypt({name:'AES-GCM',iv:data.slice(0,12)},session.key,data.slice(12));
      const {name,lat,lng,accuracy,fixAge,icon} = JSON.parse(decode.decode(content));
      if (typeof name !== 'string' || !name.trim() || !Number.isFinite(lat) || Math.abs(lat) > 90
          || !Number.isFinite(lng) || Math.abs(lng) > 180 || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > 100) return null;
      return {name:name.slice(0,24),icon:Object.hasOwn(crewIcons,icon) ? icon : 'circle',lat,lng,accuracy,member:row.member,updated:Date.now() - (Math.max(0,row.age) + Math.min(15,Math.max(0,Number(fixAge) || 0))) * 1000};
    } catch { return null; }
  }));
  return positions.filter(Boolean);
}

export function crewRelay(endpoint,key) {
  return async (session,{position,remove=false}={}) => {
    const sealed = position ? await sealPosition(session,position) : null;
    const response = await fetch(endpoint,{
      method:'POST',
      headers:{apikey:key,'content-type':'application/json'},
      body:JSON.stringify({room_id:session.room,writer_id:session.writer,sealed_position:sealed,remove_position:remove}),
      signal:AbortSignal.timeout(9000),
      cache:'no-store'
    });
    if (!response.ok) throw Error('Crew relay unavailable. Check your internet connection and try again.');
    return readPositions(session,await response.json());
  };
}

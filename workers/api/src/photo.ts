// Solo el perfil opaco generado por canvas: un único fotograma VP8 sin extensiones.
export function simpleWebP(data: ArrayBuffer) {
  const b = new Uint8Array(data);
  if (b.length < 32) return false;
  const view = new DataView(data);
  const size = view.getUint32(16,true);
  if (view.getUint32(0)!==0x52494646 || view.getUint32(4,true)!==b.length-8 ||
      view.getUint32(8)!==0x57454250 || view.getUint32(12)!==0x56503820 ||
      size+(size%2)+20!==b.length || (size%2 && b.at(-1)!==0)) return false;
  if ((b[20]&1) || b[23]!==0x9d || b[24]!==1 || b[25]!==42) return false;
  return [26,28].every(offset=>{
    const n=view.getUint16(offset,true);
    return n>0 && n<=2560;
  });
}

export async function photoId(id:string,album:string,data:ArrayBuffer){
  const prefix=new TextEncoder().encode(JSON.stringify([id,album]));
  const input=new Uint8Array(prefix.length+data.byteLength);
  input.set(prefix);input.set(new Uint8Array(data),prefix.length);
  const digest=await crypto.subtle.digest('SHA-256',input);
  return 'shot_'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}

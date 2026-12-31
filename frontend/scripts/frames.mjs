// Adaptador LOCAL de Hermes. Chromium sin navegación, independiente de la PWA.
import { chromium } from 'playwright';
import { simpleWebP } from '../../workers/api/src/photo.ts';

export async function renderFrames(reference, focuses) {
  if (!(reference instanceof Uint8Array) || !reference.length || reference.length > 12*1024*1024)
    throw Error('Referencia inválida');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({offline:true});
    const encoded = await page.evaluate(async ({source,focuses}) => {
      const bytes = Uint8Array.fromBase64(source);
      const image = await createImageBitmap(new Blob([bytes]), {imageOrientation:'from-image'});
      const {width:w,height:h} = image;
      function frame(x,y,width,height) {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,2560/Math.max(width,height));
        canvas.width = Math.max(1,Math.round(width*scale));
        canvas.height = Math.max(1,Math.round(height*scale));
        const ctx = canvas.getContext('2d',{alpha:false});
        ctx.fillStyle = 'white';
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,x,y,width,height,0,0,canvas.width,canvas.height);
        return canvas.toDataURL('image/webp',0.88).split(',')[1];
      }
      const side = Math.ceil(Math.min(w,h)/2);
      const start = (point,length) => Math.max(0,Math.min(length-side,Math.round(point*length-side/2)));
      return [frame(0,0,w,h), ...focuses.map(p => p && side >= 32 ?
        frame(start(p[0],w),start(p[1],h),side,side) : null)];
    },{source:Buffer.from(reference).toString('base64'),focuses});
    return encoded.map(value => {
      if (value === null) return null;
      // Chromium puede añadir VP8X e ICCP. Conservar solo el bloque opaco de píxeles.
      const source = Buffer.from(value,'base64');
      for (let i=12; i+8<=source.length;) {
        const n = source.readUInt32LE(i+4);
        const end = i+8+n+n%2;
        if (end>source.length) break;
        if (source.toString('ascii',i,i+4)==='VP8 ') {
          const data = new Uint8Array(12+end-i);
          data.set(source.subarray(0,12));
          data.set(source.subarray(i,end),12);
          new DataView(data.buffer).setUint32(4,data.length-8,true);
          if (data.length<=12*1024*1024 && simpleWebP(data.buffer)) return data;
          break;
        }
        i=end;
      }
      throw Error('WebP incompatible');
    });
  } finally { await browser.close(); }
}

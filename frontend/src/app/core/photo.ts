// El original y el nombre del archivo no salen del navegador.
export async function preparePhoto(file:File):Promise<Blob> {
  if(!['image/jpeg','image/webp','image/png'].includes(file.type)) throw Error('Formato');
  const image=await createImageBitmap(file,{imageOrientation:'from-image'});
  try {
    const scale=Math.min(1,2560/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    const ctx=canvas.getContext('2d',{alpha:false})!;
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.88));
    if(blob?.type!=='image/webp') throw Error('WebP no disponible');
    // Algunos motores añaden ICCP al lienzo. Reconstruir RIFF solo con los píxeles.
    const buffer=await blob.arrayBuffer();
    const view=new DataView(buffer);
    for(let i=12;i+8<=buffer.byteLength;){
      const n=view.getUint32(i+4,true);
      if(view.getUint32(i)===0x56503820){
        const header=new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]);
        new DataView(header.buffer).setUint32(4,12+n+n%2,true);
        return new Blob([header,buffer.slice(i,i+8+n+n%2)],{type:'image/webp'});
      }
      i+=8+n+n%2;
    }
    throw Error('WebP incompatible');
  } finally {image.close();}
}

const decoder = new TextDecoder('latin1');
const hints = ['Midjourney', 'Stable Diffusion', 'DALL-E', 'DALL·E', 'Adobe Firefly', 'OpenAI', 'ComfyUI', 'Gemini', 'trainedAlgorithmicMedia'];

function check(ok: boolean) {
  if (!ok) throw new Error('Unsupported or incomplete media container.');
}

// Read metadata containers only. Never search compressed samples for generator names.
export function inspectMedia(bytes: Uint8Array) {
  const size = bytes.length;
  const view = new DataView(bytes.buffer, bytes.byteOffset, size);
  const text = (a: number, b: number) => decoder.decode(bytes.subarray(a, b));
  const word = (i: number) => text(i, i + 4);
  const ai = new Set<string>();
  let credentials = false, format = '', count = 0, scanned = 0;
  const edits: {start: number; end: number; label: string; replacement?: Uint8Array}[] = [];
  function metadata(start: number, end: number) {
    scanned += end - start;
    check(scanned <= 16 * 1024 * 1024);
    const value = text(start, end).toLowerCase();
    if (/c2pa|contentcredentials/.test(value)) credentials = true;
    for (const hint of hints) if (value.includes(hint.toLowerCase())) ai.add(hint);
  }

  let flags = -1;
  if (view.getUint16(0) === 0xffd8) {
    format = 'JPEG';
    let p = 2;
    while (true) {
      check(++count < 100000 && bytes[p] === 255);
      while (bytes[p + 1] === 255) p++;
      const type = bytes[p + 1], end = p + 2 + view.getUint16(p + 2);
      check(end >= p + 4 && end <= size);
      if (type === 0xda) break;
      if (type >= 0xe1 && type <= 0xef || type === 0xfe) metadata(p + 4, end);
      if (type === 0xe1 && text(p + 4, p + 10) === 'Exif\0\0') edits.push({start:p,end,label:'EXIF (including stored GPS)'});
      p = end;
    }
  } else if ((bytes[0] === 137 && text(1, 8) === 'PNG\r\n\x1a\n') || (word(0) === 'RIFF' && word(8) === 'WEBP')) {
    const webp = word(0) === 'RIFF';
    format = webp ? 'WebP' : 'PNG';
    check(webp ? view.getUint32(4,true) + 8 === size : word(12) === 'IHDR');
    let data = false, finished = false;
    for (let p = webp ? 12 : 8; p < size;) {
      const type = word(webp ? p : p+4);
      const length = view.getUint32(webp ? p+4 : p,webp);
      const end = p + 8 + length + (webp ? length % 2 : 4);
      check(++count < 100000 && end <= size);
      if (webp ? ['VP8 ','VP8L','ANMF'].includes(type) : type === 'IDAT') data = true;
      if (webp && type === 'VP8X' && length >= 10) flags = p+8;
      if (type === 'caBX' || type === 'C2PA') credentials = true;
      if (['EXIF','eXIf','tEXt','iTXt','XMP ','C2PA','caBX'].includes(type)) metadata(p+8,p+8+length);
      if (type === (webp ? 'EXIF' : 'eXIf')) edits.push({start:p,end,label:'EXIF (including stored GPS)'});
      finished = type === 'IEND';
      p = end;
    }
    check(data && (webp || finished));
  } else if (word(4) === 'ftyp' && /^(qt  |iso.|mp4.|avc1|M4V |MSNV|dash)/.test(word(8))) {
    format = word(8) === 'qt  ' ? 'MOV' : 'MP4';
    let movie = false, samples = false;
    // Replace location boxes with equal-length padding to keep sample offsets intact.
    function boxes(p: number, limit: number, parent = '', depth = 0, keys = new Set<number>()) {
      check(depth < 12);
      const locations = new Set<number>();
      while (p < limit) {
        const n = view.getUint32(p), type = word(p+4);
        const start = p + (n === 1 ? 16 : 8);
        const end = n === 0 ? limit : p + (n === 1 ? Number(view.getBigUint64(p+8)) : n);
        check(++count < 100000 && start <= end && end <= limit);
        if (!depth && type === 'moov') movie = true;
        if (!depth && type === 'mdat') samples = true;
        if (type === 'uuid' && text(start,start+4) === '\xd8\xfe\xc3\xd6') credentials = true;
        if (type === 'keys' && parent === 'meta') {
          let key = start+8;
          for (let i=1; key<end; i++) {
            const next = key + view.getUint32(key);
            check(next >= key+8 && next <= end && i < 10000);
            if (text(key+8,next).startsWith('com.apple.quicktime.location.')) locations.add(i);
            key = next;
          }
        } else if (['moov','trak','udta','meta','ilst'].includes(type)) {
          const skip = type === 'meta' && word(start+4) !== 'hdlr' ? 4 : 0;
          if (type === 'meta') boxes(start+skip,end,type,depth+1);
          else if (type === 'ilst') boxes(start,end,type,depth+1,locations);
          else boxes(start,end,type,depth+1);
        } else if (['udta','ilst'].includes(parent) || ['uuid','XMP_','xml '].includes(type)) {
          metadata(start,end);
          if (['©xyz','loci'].includes(type) || (parent === 'ilst' && keys.has(view.getUint32(p+4)))) {
            check(n !== 1);
            edits.push({start:p+4,end,label:'Location',replacement:new TextEncoder().encode('free')});
          }
        }
        p = end;
      }
    }
    boxes(0,size);
    check(movie && samples);
  } else if (view.getUint32(0) === 0x1a45dfa3 && text(0,64).includes('webm')) {
    format = 'WebM';
    function vint(p: number, id: boolean) {
      const length = Math.clz32(bytes[p]) - 23;
      check(length <= (id ? 4 : 8) && p+length <= size);
      let value = id ? bytes[p] : bytes[p] & (255 >> length);
      for (let i=1; i<length; i++) value = value*256 + bytes[p+i];
      return {length,value,unknown: !id && value === 2**(7*length)-1};
    }
    let segment = false;
    function elements(p: number, limit: number, depth = 0) {
      check(depth < 12);
      let location = false;
      while (p < limit) {
        const id = vint(p,true), len = vint(p+id.length,false);
        const start = p+id.length+len.length, end = len.unknown ? limit : start+len.value;
        check(++count < 100000 && start <= end && end <= limit);
        if (id.value === 0x18538067) segment = true;
        if ([0x18538067,0x1254c367,0x7373,0x67c8,0x1549a966,0x1941a469,0x61a7].includes(id.value)) {
          const personal = elements(start,end,depth+1);
          if (id.value === 0x67c8 && personal) {
            // EBML Void, with a four-byte size field.
            const n = end-p-5;
            check(n>=0 && n<0xfffffff);
            edits.push({start:p,end,label:'Location',replacement:Uint8Array.of(0xec,0x10|(n>>>24),n>>>16,n>>>8,n)});
          }
        } else if ([0x45a3,0x4487,0x5741,0x466e,0x4660].includes(id.value)) {
          metadata(start,end);
          if (id.value === 0x45a3 && /^(LOCATION|GPS|RECORDING_LOCATION)(_|$)/i.test(text(start,end))) location = true;
        }
        p = end;
      }
      return location;
    }
    elements(0,size);
    check(segment);
  } else throw new Error('Unsupported file');

  let copy: Uint8Array<ArrayBuffer> | null = null;
  if (edits.length && !credentials) {
    copy = new Uint8Array(size - edits.reduce((n,e)=>n+(e.replacement ? 0 : e.end-e.start),0));
    let cursor=0, out=0;
    for (const edit of edits) {
      check(edit.start >= cursor);
      copy.set(bytes.subarray(cursor,edit.start),out);
      out += edit.start-cursor;
      if (edit.replacement) {
        copy.set(edit.replacement,out);
        out += edit.end-edit.start;
      }
      cursor=edit.end;
    }
    copy.set(bytes.subarray(cursor),out);
    if (format === 'WebP') {
      new DataView(copy.buffer).setUint32(4,copy.length-8,true);
      if (flags >= 0) copy[flags] &= ~8;
    }
  }
  return {format,credentials,ai:[...ai],fields:[...new Set(edits.map(e=>e.label))],copy};
}

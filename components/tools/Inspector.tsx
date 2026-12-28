'use client';

import { useState } from 'react';
import { Download, ScanSearch } from 'lucide-react';
import { inspectMedia } from './inspectMedia';

type Report = ReturnType<typeof inspectMedia> & { name: string; size: number };
const bytes = (n: number) => `${n.toLocaleString()} bytes`;

function download(report: Report) {
  if (!report.copy) return;
  const url = URL.createObjectURL(new Blob([report.copy]));
  const link = document.createElement('a');
  link.href = url;
  link.download = `privacy-copy.${report.format.toLowerCase()}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function Inspector() {
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function inspect(file: File) {
    setReport(undefined);
    setError('');
    if (file.size > 100_000_000) return setError('Choose a file of 100 MB or less.');
    setBusy(true);
    try {
      const result = inspectMedia(new Uint8Array(await file.arrayBuffer()));
      setReport({...result, name: file.name, size: file.size});
    } catch {
      setError('Could not read this file. Try another supported image or video with up to 16 MiB of metadata.');
    } finally {
      setBusy(false);
    }
  }

  return <section aria-label="Media inspection" style={{maxWidth:720,margin:'auto',display:'grid',gap:18,lineHeight:1.55,overflowWrap:'anywhere'}}>
    <div style={{display:'grid', justifyItems:'center',gap:12,textAlign:'center',padding:'28px 16px',border:'1px dashed var(--color-border-hover)',borderRadius:'var(--radius-lg)'}}>
      <ScanSearch size={32} color="var(--color-accent-text)" aria-hidden />
      <label htmlFor="media-file" style={{fontWeight:700,fontSize:19}}>Choose an image or video</label>
      <input id="media-file" type="file" disabled={busy} accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,.webm" style={{maxWidth:'100%'}}
        aria-invalid={!!error} aria-describedby={error ? 'media-formats media-status' : 'media-formats'}
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void inspect(file);
        }} />
      <small id="media-formats">JPG, PNG, WebP, MP4, MOV or WebM · Up to 100 MB</small>
    </div>
    <div role="status" id="media-status" style={{color:error ? 'var(--color-error)' : undefined}}>
      {busy ? 'Reading metadata…' : error || (report && <strong>{report.name} · {report.format}</strong>)}
    </div>
    {report && <>
      <dl style={{margin:0}}>
        {[
          ['AI-related terms', report.ai.join(', ') || 'None found in scanned tags'],
          ['C2PA marker', report.credentials ? 'Found · signature unverified' : 'Not found in scanned tags'],
          ['Supported privacy tags', report.fields.join(', ') || 'None found'],
          ['Original', bytes(report.size)],
          ...(report.copy ? [['Privacy copy', `${bytes(report.copy.length)} · listed tags removed`]] : []),
        ].map(([label,value]) => <div key={label} style={{display:'flex',flexWrap:'wrap',justifyContent:'space-between',gap:8,paddingBlock:12,borderBottom:'1px solid var(--color-border)'}}>
          <dt style={{color:'var(--color-text-secondary)'}}>{label}</dt><dd style={{fontWeight:600,margin:0}}>{value}</dd>
        </div>)}
      </dl>
      {report.credentials ? <p>Read-only to protect possible Content Credentials.</p> : report.copy ? <>
        <p>{report.format.match(/JPEG|PNG|WebP/) ? 'Removing EXIF can change photo orientation. ' : 'Location tags are padded to preserve video offsets, so file size stays the same. '}Other metadata may remain. Keep the original.</p>
        <button type="button" className="btn btn-primary" style={{justifySelf:'start'}} onClick={()=>download(report)}><Download size={16} aria-hidden /> Download privacy copy</button>
      </> : <p>No supported privacy tags to remove.</p>}
    </>}
    <p style={{fontSize:14,color:'var(--color-text-secondary)'}}>This check reads selected metadata. It can miss embedded or compressed tags. Results cannot establish AI authorship, detect SynthID or predict social media labels.</p>
  </section>;
}

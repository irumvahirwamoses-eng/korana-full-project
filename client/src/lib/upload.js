import JSZip from 'jszip';

// Build a zip in the browser from a folder of files (or a single zip passthrough).
export async function makeZip(fileList) {
  if (!fileList || fileList.length === 0) return null;

  const single = fileList.length === 1 ? fileList[0] : null;
  if (single && single.name.toLowerCase().endsWith('.zip')) {
    return single;
  }

  const zip = new JSZip();
  for (const file of fileList) {
    if (file.name.startsWith('.')) continue;
    const rel = typeof file.webkitRelativePath === 'string' && file.webkitRelativePath
      ? file.webkitRelativePath.replace(/^[^/]+\//, '')
      : file.name;
    if (!rel || rel === '') continue;
    zip.file(rel, file);
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const base = (single?.name || (fileList[0].webkitRelativePath || fileList[0].name).split('/')[0] || 'project')
    .replace(/\.zip$/i, '')
    .replace(/[\\/:*?"<>|]/g, '_');
  return new File([blob], `${base}.zip`, { type: 'application/zip' });
}

export function humanFileList(fileList) {
  const arr = Array.from(fileList || []);
  if (arr.length === 1) return arr[0].name;
  return `${arr.length} files`;
}

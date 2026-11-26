export function downloadBuffer(data: BlobPart, filename: string, mime: string) {
  const blob = new Blob([data], { type: mime });
  console.log(`[pitchline] ${filename} blob ${blob.size} bytes, type ${blob.type}`);
  if (!(blob.size > 1024)) {
    throw new Error(`${filename} is empty (${blob.size} bytes)`);
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

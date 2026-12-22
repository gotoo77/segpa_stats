export async function readJsonFile(file, limit) {
  if (!file || file.size > limit) throw new Error('Fichier absent ou trop volumineux.');
  return file.text();
}
export function downloadJson(value, filename) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url; a.download=filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);
}

/** Saves it to the downloads. */
export function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Safari starts the download a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Lets the person choose a file, and returns what is in it. Nothing if they closed the window. */
export function pickFile(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = () => (input.files?.[0] ? input.files[0].text().then(resolve, reject) : resolve(undefined));
    input.oncancel = () => resolve(undefined);
    input.click();
  });
}

let waiting: string[] = [];
/** Only for the trial branch: sends what happened to the script that plays the touches. */
export const tell = (what: string) => {
  if (waiting.length === 0) setTimeout(() => {
    const body = waiting.join('\n');
    waiting = [];
    fetch('http://127.0.0.1:9999/', { method: 'POST', body }).catch(() => {});
  }, 200);
  waiting.push(`${new Date().toISOString().slice(11, 23)} ${what}`);
};

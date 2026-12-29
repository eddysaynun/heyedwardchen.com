export type Entry = {
  slug: string;
  title: string;
  tags: string[];
  topic: string;
  links: string[];
  series?: string;
  order?: number;
};

let entries: Entry[] | undefined;
export async function library() {
  if (!entries) {
    const response = await fetch('/reading-index.json');
    if (!response.ok) throw new Error('Missing reading index');
    entries = await response.json() as Entry[];
  }
  return entries;
}

export function saved(key: 'visits' | 'excerpts'): string[] {
  try {
    const items = JSON.parse(localStorage.getItem('reading:' + key) || '[]');
    return items.filter((item: unknown) => typeof item === 'string');
  } catch { return []; }
}

export function remember(key: 'visits' | 'excerpts', value: string) {
  try {
    const items = [value, ...saved(key).filter(item => item !== value)];
    if (key === 'visits') items.length = Math.min(200, items.length);
    localStorage.setItem('reading:' + key, JSON.stringify(items));
    return true;
  } catch { return false; }
}

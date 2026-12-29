import { showArticleDialog } from '../utils/article-dialog';
import '../styles/code-tools.css';

const text = (zh: string, en: string) => document.documentElement.lang === 'en' ? en : zh;
const icons = {
  wrap: 'M3 5h18M3 11h14a4 4 0 0 1 0 8h-5m3-3-3 3 3 3M3 19h4',
  numbers: 'M10 5h11M10 12h11M10 19h11M3 4l2-1v5M3 14a2 2 0 1 1 4 0l-4 5h4',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  close: 'M5 5l14 14M19 5 5 19',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
};
const extensions: Record<string, string> = {
  python:'py', javascript:'js', typescript:'ts', bash:'sh', shell:'sh', markdown:'md',
  rust:'rs', ruby:'rb', plaintext:'txt', text:'txt', dockerfile:'Dockerfile',
};

document.addEventListener('i18n:change', () => {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.code-tools button')) {
    btn.title = text(btn.dataset.zh!, btn.dataset.en!);
    btn.setAttribute('aria-label', btn.title);
  }
});

// Shiki emits one empty span for the final newline. Keep it in the DOM
// for lossless copying, but do not give it a line number or a permalink.
function codeLines(root: HTMLElement) {
  const lines = [...root.querySelectorAll<HTMLElement>('code > .line')];
  if (lines.length > 1 && !lines.at(-1)!.textContent) lines.pop();
  return lines;
}

function mark(lines: HTMLElement[], first: number, last: number) {
  lines.forEach((line, i) => line.classList.toggle('line-hit', i >= first && i <= last));
}

export function attach(block: HTMLElement, dialog?: HTMLDialogElement) {
  if (block.querySelector('.code-tools')) return;
  const pre = block.querySelector('pre')!;
  const code = pre.querySelector('code')!;
  const lines = codeLines(pre);
  const tools = document.createElement('div');
  tools.className = 'code-tools';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  tools.append(status);
  block.append(tools);
  let timer: number;
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = text('已复制', 'Copied');
      clearTimeout(timer);
      timer = window.setTimeout(() => status.textContent = '', 1800);
    } catch {
      if (value === code.textContent) getSelection()?.selectAllChildren(code);
      else window.prompt(text('复制链接', 'Copy link'), value);
    }
  }
  function button(id: keyof typeof icons, zh: string, en: string, run: () => void) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.tool = id;
    btn.dataset.zh = zh;
    btn.dataset.en = en;
    btn.title = text(zh, en);
    btn.setAttribute('aria-label', btn.title);
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + icons[id] + '"/></svg>';
    btn.onclick = run;
    tools.append(btn);
    return btn;
  }
  function toggle(id: 'wrap' | 'numbers', zh: string, en: string) {
    const name = 'code-' + id;
    const btn = button(id, zh, en, () => {
      btn.setAttribute('aria-pressed', String(pre.classList.toggle(name)));
      if (id === 'wrap' && pre.classList.contains(name)) pre.scrollLeft = 0;
    });
    btn.setAttribute('aria-pressed', String(pre.classList.contains(name)));
  }

  toggle('wrap', '自动换行', 'Wrap lines');
  if (lines.length) {
    toggle('numbers', '行号 · 点击选择起止行', 'Line numbers · Tap start and end lines');
    let anchor = -1;
    lines.forEach((line, i) => line.dataset.number = String(i + 1));
    pre.onclick = event => {
      if (!pre.classList.contains('code-numbers') || !(event.target instanceof Element)) return;
      const line = event.target.closest<HTMLElement>('.line');
      if (!line || event.clientX > line.getBoundingClientRect().left + parseFloat(getComputedStyle(line).paddingLeft)) return;
      event.stopPropagation();
      const i = lines.indexOf(line);
      if (anchor === -1) { anchor = i; mark(lines, i, i); }
      else { mark(lines, Math.min(anchor, i), Math.max(anchor, i)); anchor = -1; }
    };
  }
  const share = button('link', '复制代码链接（可选中多行）', 'Copy link to code or selected lines', () => {
    const selection = getSelection();
    if (selection?.rangeCount && !selection.isCollapsed && code.contains(selection.anchorNode) && code.contains(selection.focusNode)) {
      const range = selection.getRangeAt(0);
      lines.forEach(line => line.classList.toggle('line-hit', range.intersectsNode(line)));
    }
    const selected = lines.filter(line => line.classList.contains('line-hit'));
    const range = selected.length ? '-L' + selected[0].dataset.number +
      (selected.length > 1 ? '-L' + selected.at(-1)!.dataset.number : '') : '';
    void copy(location.origin + location.pathname + '#code-' + block.dataset.code + range);
  });
  share.onmousedown = event => event.preventDefault();
  button('download', '下载代码', 'Download code', () => {
    const lang = pre.dataset.language || 'txt';
    const ext = extensions[lang] || (/^[a-z0-9]+$/i.test(lang) ? lang : 'txt');
    const a = document.createElement('a');
    a.download = location.pathname.split('/').filter(Boolean).pop() + '-' + block.dataset.code + '.' + ext;
    a.href = URL.createObjectURL(new Blob([code.textContent!], { type: 'text/plain' }));
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  if (dialog) {
    button('copy', '复制代码', 'Copy code', () => void copy(code.textContent!));
    button('close', '退出全屏', 'Exit full screen', () => dialog.close());
  } else button('full', '全屏', 'Full screen', () => fullscreen(block));
}

export function fullscreen(block: HTMLElement) {
  if (document.querySelector('dialog:modal')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'code-screen markdown-body';
  dialog.dataset.code = block.dataset.code;
  dialog.setAttribute('aria-label', text('全屏代码', 'Full-screen code'));
  const pre = block.querySelector('pre')!;
  const clone = pre.cloneNode(true) as HTMLPreElement;
  let pointer = '';
  clone.onpointerdown = event => { pointer = event.pointerType; };
  clone.ondblclick = () => { if (pointer === 'mouse') dialog.close(); };
  dialog.append(clone);
  attach(dialog, dialog);
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  showArticleDialog(dialog);
  clone.scrollLeft = pre.scrollLeft;
  clone.querySelector('.line-hit')?.scrollIntoView({ block:'center' });
}

export function reveal(blocks: HTMLElement[]) {
  const match = /^#code-(\d+)(?:-L(\d+)(?:-L(\d+))?)?$/.exec(location.hash);
  if (!match) return;
  const block = blocks[Number(match[1]) - 1];
  if (!block) return;
  const lines = codeLines(block);
  const first = Number(match[2] || 1) - 1;
  const last = Number(match[3] || match[2] || 1) - 1;
  if (first < 0 || last < first || (match[2] && !lines[last])) return;
  document.querySelectorAll('.line-hit').forEach(line => line.classList.remove('line-hit'));
  block.querySelector<HTMLButtonElement>('.code-fold[aria-expanded=false]')?.click();
  if (match[2]) {
    attach(block);
    block.querySelector('pre')!.classList.add('code-numbers');
    block.querySelector('[data-tool=numbers]')?.setAttribute('aria-pressed', 'true');
    mark(lines, first, last);
  }
  const target = lines[first] || block;
  target.scrollIntoView({ block: 'center', inline: 'nearest', behavior:'instant' });
}

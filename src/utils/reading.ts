import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import type { RootContent, Root } from 'mdast';

const parser = remark().use(remarkGfm);

export function readMinutes(markdown: string) {
  let prose = '';
  let lines = 0;
  function visit(node: Root | RootContent) {
    if (node.type === 'code') lines += node.value.split('\n').filter(line => line.trim()).length;
    else if (node.type === 'text' || node.type === 'inlineCode') prose += node.value + ' ';
    else if ('children' in node) node.children.forEach(visit);
  }
  visit(parser.parse(markdown));
  const characters = prose.match(/\p{Script=Han}/gu)?.length ?? 0;
  const words = prose.replace(/\p{Script=Han}/gu, ' ').match(/[\p{Letter}\d]+/gu)?.length ?? 0;
  return Math.max(1, Math.ceil(characters / 450 + words / 220 + lines / 30));
}

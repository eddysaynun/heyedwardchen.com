export const legacyTag = 'LLM 安全，提示词注入，安全策略，行业对比，AI 应用';

export function canonicalTag(value: string) {
  const name = value.trim();
  if (name === legacyTag) return 'LLM 安全';
  if (name.toLowerCase() === 'obsidian') return 'Obsidian';
  return name;
}

export function normalizeTags(tags: string[]) {
  return [...new Set(tags.flatMap(tag => tag.split('，')).map(canonicalTag).filter(Boolean))];
}

// Keep controls outside the scrollable content and out of the RSS pipeline.
export default function rehypeBlocks() {
  return function visit(node) {
    node.children?.forEach((child, index) => {
      visit(child);
      if (child.tagName === 'table') {
        node.children[index] = {
          type: 'element', tagName: 'div',
          properties: { className: ['table-scroll'], tabIndex: 0, role: 'group', ariaLabel: '表格' },
          children: [child],
        };
      } else if (child.tagName === 'pre' && child.children.some(n => n.tagName === 'code')) {
        node.children[index] = {
          type: 'element', tagName: 'div', properties: { className: ['code-block'] },
          children: [child, {
            type: 'element', tagName: 'button',
            properties: { type: 'button', className: ['copy-code-btn'], ariaLabel: '复制代码', dataI18nAriaLabel: 'blog.copyCode' },
            children: [],
          }],
        };
      }
    });
  };
}

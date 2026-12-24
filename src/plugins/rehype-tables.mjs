// Scroll the surrounding block so the table keeps its native column sizing.
export default function rehypeTables() {
  return function visit(node) {
    node.children?.forEach((child, index) => {
      visit(child);
      if (child.tagName !== 'table') return;
      node.children[index] = {
        type: 'element',
        tagName: 'div',
        properties: { className: ['table-scroll'], tabIndex: 0, role: 'group', ariaLabel: '表格' },
        children: [child],
      };
    });
  };
}

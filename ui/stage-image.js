// 用阶梯卡片的文本在本地画布排版，不受窗口、滚动位置和选装折叠状态影响。
(() => {
  'use strict';

  const cardWidth = 340, padding = 20, gap = 16, margin = 24;
  const inner = cardWidth - padding * 2;
  const colors = {
    normal: ['#edf5f2', '#295c50', '#304451'],
    removed: ['#fdf0f0', '#a03943', '#864147'],
    option: ['#fdf5e6', '#815c1e', '#574a35'],
  };

  function render(panel) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建图片画布，请重启程序后重试。');
    const family = getComputedStyle(document.body).fontFamily;
    const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px ${family}`; };
    const measure = text => ctx.measureText(text).width;
    function wrap(text, width) {
      const lines = [];
      for (const paragraph of text.split(/\r?\n/)) {
        if (measure(paragraph) <= width) {
          lines.push(paragraph);
          continue;
        }
        let line = '';
        // 数字和单位一起折行，避免右括号和标点单独成行。
        const words = paragraph.match(/[（(]?(?:[a-zA-Z0-9]+(?:[./-][a-zA-Z0-9]+)*|.)[）)：，。%、+]*/gu) || [];
        for (const word of words) {
          for (const part of measure(word) > width ? [...word] : [word]) {
            if (line && measure(line + part) > width) {
              lines.push(line.trimEnd());
              line = '';
            }
            if (line || part.trim()) line += part;
          }
        }
        lines.push(line.trimEnd());
      }
      return lines;
    }

    const cards = Array.from(panel.querySelectorAll('.ladder-column'), card => {
      const price = card.querySelector('.ladder-price');
      font(19, 650);
      const name = wrap(card.querySelector('h4').textContent, inner);
      const groups = Array.from(card.querySelectorAll('.ladder-card-summary ul'), list => {
        const heading = list.previousElementSibling;
        const option = heading.tagName === 'SUMMARY';
        const removed = heading.classList.contains('ladder-section-removed');
        const label = option ? `选装配置 · ${list.children.length} 项` : heading.textContent;
        font(14, 600);
        const title = wrap(label, inner - 20);
        font(14);
        const items = Array.from(list.children, item => wrap(item.textContent, inner - 4));
        const height = title.length * 20 + 12 + items.reduce((n, lines) => n + lines.length * 21 + 12, 0);
        return {title, items, height, palette: option ? colors.option : removed ? colors.removed : colors.normal};
      });
      return {
        name, groups, base: card.classList.contains('is-base'),
        badge: card.querySelector('.ladder-badge').textContent,
        price: price.firstChild.textContent, unit: price.querySelector('small').textContent,
        delta: price.querySelector('.ladder-price-delta')?.textContent,
      };
    });
    if (!cards.length) throw new Error('请勾选至少一个输出版型。');

    const width = 2 * margin + cards.length * (cardWidth + gap) - gap;
    font(24, 700);
    const title = wrap(panel.querySelector('.ladder-heading h2').textContent, width - 2 * margin - 16);
    const cardTop = margin + title.length * 32 + 16;
    const priceY = 62 + Math.max(...cards.map(c => c.name.length)) * 26 + 24;
    const groupY = priceY + 38;
    const bodyHeight = Math.max(...cards.map(c => c.groups.reduce((h, group) => h + group.height + 12, 0)));
    const cardHeight = groupY + bodyHeight + 4;
    const height = cardTop + cardHeight + margin;
    // 常规图按 2 倍清晰度输出，超宽或超长时限制画布总像素和边长。
    const scale = Math.min(2, Math.sqrt(16000000 / (width * height)), 16384 / Math.max(width, height));
    const tooLarge = '图片过大，请减少输出版型或隐藏部分配置后重试。';
    if (scale < 0.5) throw new Error(tooLarge);
    canvas.width = Math.floor(width * scale);
    canvas.height = Math.floor(height * scale);
    try {
      ctx.scale(scale, scale);
      ctx.textBaseline = 'middle';
      function box(x, y, w, h, r, fill, stroke) {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
        else ctx.rect(x, y, w, h);
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
      }
      function text(lines, x, y, step, color) {
        ctx.fillStyle = color;
        lines.forEach((line, i) => ctx.fillText(line, x, y + i * step));
      }
      ctx.fillStyle = '#eef5f3';
      ctx.fillRect(0, 0, width, height);
      box(margin, margin + 4, 5, 24, 2, '#0f8371');
      font(24, 700);
      text(title, margin + 16, margin + 16, 32, '#132c34');

      cards.forEach((card, i) => {
        ctx.save();
        ctx.translate(margin + i * (cardWidth + gap), cardTop);
        box(0, 0, cardWidth, cardHeight, 16, '#fff', card.base ? '#6dbba9' : '#d7e5e2');
        ctx.translate(padding, 0);
        font(12, 600);
        box(0, 18, measure(card.badge) + 20, 24, 12, card.base ? '#0f8371' : '#eef2f4');
        text([card.badge], 10, 30, 0, card.base ? '#fff' : '#526570');
        font(19, 650);
        text(card.name, 0, 68, 26, '#131f2b');
        font(32, 700);
        text([card.price], 0, priceY, 0, '#132c34');
        const unitX = measure(card.price) + 7;
        font(12);
        text([card.unit], unitX, priceY + 5, 0, '#5d6d79');
        if (card.delta) {
          font(13, 600);
          const w = measure(card.delta) + 18;
          box(inner - w, priceY - 12, w, 24, 12, '#e6f3ed');
          text([card.delta], inner - w + 9, priceY, 0, '#176451');
        }
        let y = groupY;
        for (const group of card.groups) {
          const [bg, accent, ink] = group.palette;
          const h = group.title.length * 20 + 12;
          box(0, y, inner, h, 7, bg);
          font(14, 600);
          text(group.title, 10, y + 16, 20, accent);
          y += h;
          font(14);
          group.items.forEach((lines, index) => {
            if (index) {
              ctx.fillStyle = '#e8efec';
              ctx.fillRect(0, y, inner, 1);
            }
            text(lines, 2, y + 16, 21, ink);
            y += lines.length * 21 + 12;
          });
          y += 12;
        }
        ctx.restore();
      });
      const png = canvas.toDataURL('image/png');
      if (!png.startsWith('data:image/png;base64,')) throw new Error(tooLarge);
      return png;
    } finally {
      canvas.width = canvas.height = 0;
    }
  }

  window.StageImage = {render};
})();

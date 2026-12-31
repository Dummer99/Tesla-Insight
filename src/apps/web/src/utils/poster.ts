/**
 * 分享长图（1080 × 1920）纯 Canvas 绘制：无第三方依赖，使用设计令牌同款配色。
 * 仅消费已格式化好的展示文本（不在前端重算业务指标）。
 */
export interface PosterStat {
  label: string;
  value: string;
  unit?: string;
}

export interface PosterInput {
  title: string;
  periodLabel: string;
  kmText: string;
  distanceUnit: string;
  compareText?: string;
  stats: PosterStat[];
  footer: string;
}

const WIDTH = 1080;
const HEIGHT = 1920;
const FONT_STACK = '"Manrope", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

export function renderReportPoster(input: PosterInput): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.reject(new Error('当前浏览器不支持 Canvas'));

  // 背景
  ctx.fillStyle = '#060607';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = ctx.createRadialGradient(WIDTH - 120, 120, 0, WIDTH - 120, 120, 620);
  glow.addColorStop(0, 'rgba(232,33,39,0.22)');
  glow.addColorStop(1, 'rgba(232,33,39,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, WIDTH, 900);

  // 品牌
  roundRect(ctx, 80, 96, 72, 72, 22);
  ctx.fillStyle = '#F4F4F6';
  ctx.fill();
  ctx.fillStyle = '#E82127';
  ctx.font = `800 30px ${FONT_STACK}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('T', 102, 134);
  ctx.fillStyle = '#F4F4F6';
  ctx.font = `800 30px ${FONT_STACK}`;
  ctx.fillText('TESLA', 176, 134);
  ctx.fillStyle = '#ABABB5';
  ctx.font = `300 30px ${FONT_STACK}`;
  ctx.fillText('INSIGHT', 288, 134);

  // 标题区
  ctx.fillStyle = '#FF4349';
  ctx.font = `700 26px ${FONT_STACK}`;
  ctx.fillText('REPORT · 车主数据洞察', 80, 300);
  ctx.fillStyle = '#F4F4F6';
  ctx.font = `650 96px ${FONT_STACK}`;
  ctx.fillText(input.title, 80, 400);
  ctx.fillStyle = '#ABABB5';
  ctx.font = `500 42px ${FONT_STACK}`;
  ctx.fillText(input.periodLabel, 80, 490);

  // 主数值（里程）
  ctx.fillStyle = '#F4F4F6';
  ctx.font = `300 220px ${FONT_STACK}`;
  const kmWidth = ctx.measureText(input.kmText).width;
  ctx.fillText(input.kmText, 80, 760);
  ctx.fillStyle = '#ABABB5';
  ctx.font = `500 52px ${FONT_STACK}`;
  ctx.fillText(input.distanceUnit, 80 + kmWidth + 24, 820);
  ctx.fillStyle = '#85858F';
  ctx.font = `500 32px ${FONT_STACK}`;
  ctx.fillText(input.compareText ?? ' ', 80, 900);

  // 指标网格（2 列）
  const gridTop = 1010;
  const cardW = 440;
  const cardH = 210;
  const gap = 40;
  input.stats.slice(0, 6).forEach((stat, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = 80 + col * (cardW + gap);
    const y = gridTop + row * (cardH + gap);
    roundRect(ctx, x, y, cardW, cardH, 36);
    ctx.fillStyle = '#111113';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#85858F';
    ctx.font = `700 24px ${FONT_STACK}`;
    ctx.fillText(stat.label, x + 36, y + 62);
    ctx.fillStyle = '#F4F4F6';
    ctx.font = `600 68px ${FONT_STACK}`;
    ctx.fillText(stat.value, x + 36, y + 142);
    if (stat.unit) {
      ctx.fillStyle = '#85858F';
      ctx.font = `500 28px ${FONT_STACK}`;
      const valueWidth = ctx.measureText(stat.value).width;
      ctx.fillText(stat.unit, x + 36 + Math.min(cardW - 90, valueWidth * 0.94 + 16), y + 156);
    }
  });

  // 页脚
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(80, HEIGHT - 200, WIDTH - 160, 2);
  ctx.fillStyle = '#85858F';
  ctx.font = `500 28px ${FONT_STACK}`;
  ctx.fillText(input.footer, 80, HEIGHT - 140);
  ctx.fillStyle = '#6B6B76';
  ctx.font = `500 24px ${FONT_STACK}`;
  ctx.fillText('Tesla Insight · 数据来自只读 TeslaMate 底座', 80, HEIGHT - 92);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('长图生成失败'));
    }, 'image/png');
  });
}

import { getColorDef } from '../../shared/station/customization';
import type { StationColorId, StationSkinId } from '../../shared/station/types';

const OUTLINE = '#101426';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawAccessory(ctx: CanvasRenderingContext2D, skinId: StationSkinId) {
  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (skinId) {
    case 'none':
      break;
    case 'etoile': {
      ctx.translate(38, 18);
      ctx.rotate(-0.24);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? 13 : 5.6;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'couronne': {
      ctx.translate(50, 18);
      ctx.rotate(-0.1);
      ctx.beginPath();
      ctx.moveTo(-19, 9);
      ctx.lineTo(-22, -9);
      ctx.lineTo(-8, -1);
      ctx.lineTo(0, -14);
      ctx.lineTo(9, -1);
      ctx.lineTo(22, -9);
      ctx.lineTo(18, 9);
      ctx.closePath();
      ctx.fillStyle = '#FACC15';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -1, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      break;
    }
    case 'antenne': {
      ctx.translate(50, 18);
      ctx.rotate(0.14);
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -15);
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(0, -15);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = OUTLINE;
      ctx.beginPath();
      ctx.arc(0, -17, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'bonnet': {
      ctx.translate(50, 22);
      ctx.rotate(-0.05);
      ctx.beginPath();
      ctx.arc(0, 6, 24, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = '#475569';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, -26, 1, 52, 10, 5);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'casque_audio': {
      ctx.translate(50, 50);
      ctx.beginPath();
      ctx.arc(0, 0, 35, Math.PI, 0, false);
      ctx.lineWidth = 9;
      ctx.strokeStyle = OUTLINE;
      ctx.stroke();
      ctx.lineWidth = 4.4;
      ctx.strokeStyle = '#475569';
      ctx.stroke();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3.2;
      roundRect(ctx, -43, -8, 12, 22, 6);
      ctx.fillStyle = '#64748B';
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, 31, -8, 12, 22, 6);
      ctx.fillStyle = '#64748B';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'pousse': {
      ctx.translate(50, 18);
      ctx.beginPath();
      ctx.moveTo(0, 7);
      ctx.quadraticCurveTo(1, -2, 2, -10);
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = '#16A34A';
      ctx.stroke();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(-8, -7, 8.5, 4.8, 0.55, 0, Math.PI * 2);
      ctx.fillStyle = '#4ADE80';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(10, -9, 8.5, 4.8, -0.5, 0, Math.PI * 2);
      ctx.fillStyle = '#22C55E';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'sorcier': {
      ctx.translate(50, 20);
      ctx.rotate(-0.1);
      ctx.beginPath();
      ctx.ellipse(0, 7, 31, 7.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5B21B6';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-19, 6);
      ctx.lineTo(-4, -26);
      ctx.lineTo(12, -13);
      ctx.lineTo(19, 6);
      ctx.closePath();
      ctx.fillStyle = '#7C3AED';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(-15, 1, 30, 5);
      break;
    }
    case 'oreilles_chat': {
      ctx.translate(50, 24);
      ctx.lineWidth = 3.2;
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(-24, 8);
      ctx.lineTo(-26, -16);
      ctx.lineTo(-5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24, 8);
      ctx.lineTo(26, -16);
      ctx.lineTo(5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F472B6';
      ctx.beginPath();
      ctx.moveTo(-20, 3);
      ctx.lineTo(-21, -10);
      ctx.lineTo(-10, -1);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(20, 3);
      ctx.lineTo(21, -10);
      ctx.lineTo(10, -1);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'fraise': {
      ctx.translate(52, 17);
      ctx.rotate(0.16);
      ctx.beginPath();
      ctx.arc(0, 2, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#F43F5E';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, -5);
      ctx.lineTo(0, -13);
      ctx.lineTo(8, -5);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fillStyle = '#22C55E';
      ctx.lineWidth = 2.2;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'casquette': {
      ctx.translate(50, 22);
      ctx.beginPath();
      ctx.arc(0, 4, 24, Math.PI, 0, false);
      ctx.closePath();
      ctx.fillStyle = '#3B82F6';
      ctx.lineWidth = 3.2;
      ctx.fill();
      ctx.stroke();
      roundRect(ctx, -4, 1, 34, 8.5, 4);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'halo': {
      ctx.translate(50, 11);
      ctx.rotate(-0.08);
      ctx.beginPath();
      ctx.ellipse(0, 0, 23, 6.2, 0, 0, Math.PI * 2);
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 7.5;
      ctx.stroke();
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 3.8;
      ctx.stroke();
      break;
    }
    case 'cornes': {
      ctx.translate(50, 24);
      ctx.lineWidth = 3.2;
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(-20, 6);
      ctx.quadraticCurveTo(-32, -4, -22, -19);
      ctx.quadraticCurveTo(-16, -9, -9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20, 6);
      ctx.quadraticCurveTo(32, -4, 22, -19);
      ctx.quadraticCurveTo(16, -9, 9, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'fleur': {
      ctx.translate(30, 24);
      ctx.fillStyle = '#EC4899';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(0, 0, 4.3, 0, Math.PI * 2);
      ctx.fillStyle = '#FACC15';
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'cowboy': {
      ctx.translate(50, 20);
      ctx.rotate(-0.07);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 5, 32, 6.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#92400E';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-17, 2);
      ctx.lineTo(-13, -13);
      ctx.lineTo(13, -13);
      ctx.lineTo(17, 2);
      ctx.closePath();
      ctx.fillStyle = '#B45309';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-16, -3, 32, 5);
      break;
    }
    case 'oreilles_lapin': {
      ctx.translate(50, 22);
      ctx.lineWidth = 3.2;
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      ctx.ellipse(-10.5, -9, 6.2, 15.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(10.5, -9, 6.2, 15.5, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F9A8D4';
      ctx.beginPath();
      ctx.ellipse(-10.5, -8, 3, 9, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(10.5, -8, 3, 9, 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
  ctx.restore();
}

export interface OrbCanvasOptions {
  colorId: StationColorId;
  skinId: StationSkinId;
  avatar?: string;
  photoImg?: HTMLImageElement | null;
  fallen?: boolean;
  ghost?: boolean;
}

export function createGlassOrbCanvas({
  colorId,
  skinId,
  avatar = '🦊',
  photoImg = null,
  fallen = false,
  ghost = false,
}: OrbCanvasOptions): HTMLCanvasElement {
  const size = 128;
  const scale = size / 100;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  const c = getColorDef(colorId);

  if (fallen) {
    // Shattered black glass orb lying on the ground
    ctx.save();
    ctx.fillStyle = 'rgba(4,5,10,0.62)';
    ctx.beginPath();
    ctx.ellipse(50, 68, 44, 20, 0, 0, Math.PI * 2);
    ctx.fill();

    // Scattered glass shards
    const shards: Array<[number[], string, string]> = [
      [[8, 72, 18, 64, 21, 76], '#181C2B', '#E2E8F0'],
      [[15, 82, 28, 76, 24, 88], '#0E111C', '#94A3B8'],
      [[82, 66, 93, 72, 80, 79], '#1A1F30', '#E2E8F0'],
      [[73, 83, 86, 82, 78, 90], '#111422', '#CBD5E1'],
      [[48, 88, 57, 84, 54, 94], c.body, '#E2E8F0'],
      [[27, 42, 33, 35, 37, 43], '#CBD5E1', OUTLINE],
    ];
    for (const [pts, fill, stroke] of shards) {
      ctx.beginPath();
      ctx.moveTo(pts[0], pts[1]);
      ctx.lineTo(pts[2], pts[3]);
      ctx.lineTo(pts[4], pts[5]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.3;
      ctx.fill();
      ctx.stroke();
    }

    // Broken dark obsidian sphere
    const dg = ctx.createRadialGradient(38, 48, 4, 50, 58, 36);
    dg.addColorStop(0, '#2C3246');
    dg.addColorStop(0.5, '#0C0E16');
    dg.addColorStop(1, '#040509');
    ctx.beginPath();
    ctx.ellipse(50, 58, 34, 26, 0, 0, Math.PI * 2);
    ctx.fillStyle = dg;
    ctx.fill();

    // Clipped faint pdp inside black cracked orb
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(50, 58, 32, 24, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = 0.25;
    if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
      ctx.filter = 'grayscale(1) contrast(1.3)';
      ctx.drawImage(photoImg, 16, 32, 68, 52);
      ctx.filter = 'none';
    } else {
      ctx.font = '32px "Apple Color Emoji","Segoe UI Emoji",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(avatar, 50, 60);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(5,7,14,0.52)';
    ctx.fillRect(0, 0, 100, 100);
    ctx.restore();

    // Broken rim stroke + subtle colored fragment
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.ellipse(50, 58, 34, 26, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = c.body;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(50, 58, 34, 26, 0, Math.PI * 1.15, Math.PI * 1.72);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Spiderweb glass cracks
    const drawCrackPath = () => {
      ctx.beginPath();
      ctx.moveTo(52, 54); ctx.lineTo(28, 39);
      ctx.moveTo(52, 54); ctx.lineTo(76, 41);
      ctx.moveTo(52, 54); ctx.lineTo(24, 69);
      ctx.moveTo(52, 54); ctx.lineTo(78, 72);
      ctx.moveTo(52, 54); ctx.lineTo(50, 33);
      ctx.moveTo(52, 54); ctx.lineTo(47, 83);
      ctx.moveTo(37, 45); ctx.lineTo(46, 64); ctx.lineTo(64, 62); ctx.lineTo(62, 46); ctx.closePath();
    };
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    drawCrackPath();
    ctx.stroke();
    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 2.1;
    drawCrackPath();
    ctx.stroke();

    // Impact glint
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(52, 54, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return canvas;
  }

  // Live or Ghost glossy glass orb
  ctx.save();
  if (ghost) ctx.globalAlpha = 0.68;

  const rimGrad = ctx.createRadialGradient(38, 38, 4, 50, 53, 36);
  rimGrad.addColorStop(0, ghost ? '#94A3B8' : c.highlight);
  rimGrad.addColorStop(0.5, ghost ? '#1E293B' : c.body);
  rimGrad.addColorStop(1, ghost ? '#070A12' : c.shade);

  ctx.beginPath();
  ctx.arc(50, 53, 34.5, 0, Math.PI * 2);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Inner cavity
  ctx.beginPath();
  ctx.arc(50, 53, 29, 0, Math.PI * 2);
  ctx.fillStyle = ghost ? '#0A0D18' : '#0F172A';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUTLINE;
  ctx.stroke();

  // Clipped player PDP (photo OR emoji)
  ctx.save();
  ctx.beginPath();
  ctx.arc(50, 53, 28.5, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = ghost ? 0.45 : 1;
  if (photoImg && photoImg.complete && photoImg.naturalWidth > 0) {
    if (ghost) ctx.filter = 'grayscale(1) contrast(1.2)';
    const iw = photoImg.naturalWidth;
    const ih = photoImg.naturalHeight;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;
    ctx.drawImage(photoImg, sx, sy, side, side, 21, 24, 58, 58);
    ctx.filter = 'none';
  } else {
    ctx.fillStyle = ghost ? '#0A0D18' : c.body;
    ctx.fillRect(21, 24, 58, 58);
    ctx.fillStyle = 'rgba(11,16,36,0.34)';
    ctx.fillRect(21, 24, 58, 58);
    ctx.font = '34px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(avatar, 50, 56);
  }
  ctx.restore();

  // Ghost hairline cracks
  if (ghost) {
    ctx.strokeStyle = 'rgba(226,232,240,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(50, 50); ctx.lineTo(32, 36);
    ctx.moveTo(50, 50); ctx.lineTo(72, 44);
    ctx.moveTo(50, 50); ctx.lineTo(40, 73);
    ctx.moveTo(50, 50); ctx.lineTo(68, 69);
    ctx.stroke();
  }

  // Dome lighting overlay
  const gg = ctx.createRadialGradient(38, 36, 4, 50, 53, 30);
  gg.addColorStop(0, 'rgba(255,255,255,0.46)');
  gg.addColorStop(0.32, 'rgba(255,255,255,0.06)');
  gg.addColorStop(0.75, 'rgba(10,14,28,0.16)');
  gg.addColorStop(1, ghost ? 'rgba(0,0,0,0.82)' : 'rgba(10,14,28,0.58)');
  ctx.beginPath();
  ctx.arc(50, 53, 29, 0, Math.PI * 2);
  ctx.fillStyle = gg;
  ctx.fill();

  // Curved glass specular crescent highlight
  ctx.fillStyle = ghost ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.moveTo(28, 44);
  ctx.bezierCurveTo(31, 31, 44, 24, 58, 27);
  ctx.bezierCurveTo(45, 29, 35, 35, 32, 46);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(38, 34);
  ctx.rotate(-0.48);
  ctx.beginPath();
  ctx.ellipse(0, 0, 7, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Lower bounce caustic highlight
  ctx.strokeStyle = ghost ? '#94A3B8' : c.highlight;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.globalAlpha = ghost ? 0.35 : 0.75;
  ctx.beginPath();
  ctx.moveTo(36, 76);
  ctx.quadraticCurveTo(52, 83, 67, 74);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Modular accessory perched on top
  drawAccessory(ctx, skinId);

  ctx.restore();
  return canvas;
}

// Keep backward-compatible alias if referenced anywhere
export function createAstronautCanvas(
  colorId: StationColorId,
  skinId: StationSkinId,
  fallen = false
): HTMLCanvasElement {
  return createGlassOrbCanvas({ colorId, skinId, fallen });
}

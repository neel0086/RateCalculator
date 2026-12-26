import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  readBoxLayoutStore,
  saveBoxLayoutDraft,
  saveBoxLayoutProject,
} from '../utils/boxLayoutStorage';

const DEFAULT_FORM = {
  dimensionUnit: 'mm',
  L: '0',
  W: '0',
  H: '0',
  nest: 'interlock',
  top: '0',
  p4reduce: '0',
  closing: '0',
  paste: '0',
  flapArrangement: 'two',
  cols: '0',
  rows: '0',
  outlineWidth: '0',
  labelFont: 'Arial',
  labelFontSize: '4',
  autoFlapDefaults: { top: true, p4reduce: true },
};

const FONTS = ['Arial', 'Calibri', 'Segoe UI', 'Verdana', 'Tahoma', 'Times New Roman', 'Courier New'];
const dimensionKeys = ['L', 'W', 'H'];
const flapKeys = ['top', 'p4reduce', 'closing', 'paste'];
const inputClass = 'smart-rate-input block w-full rounded-md border px-3 py-2 text-sm text-gray-900 focus:outline-none';
const buttonClass = 'rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400';

const normalizeForm = (form) => {
  const source = form || {};
  const { flapUnit, ...savedFields } = source;
  delete savedFields.gap;
  delete savedFields.margin;
  const dimensionUnit = source.dimensionUnit || 'mm';
  const flapUnitFactor = flapUnit && flapUnit !== dimensionUnit
    ? (flapUnit === 'mm' ? 1 / 25.4 : 25.4)
    : 1;
  const autoFlapDefaults = {
    top: source.autoFlapDefaults?.top ?? (source.top == null || Number(source.top) === 0),
    p4reduce: source.autoFlapDefaults?.p4reduce ?? (source.p4reduce == null || Number(source.p4reduce) === 0),
  };
  return {
    ...DEFAULT_FORM,
    ...savedFields,
    dimensionUnit,
    top: source.top == null ? DEFAULT_FORM.top : String(Number(source.top) * flapUnitFactor),
    p4reduce: source.p4reduce == null ? DEFAULT_FORM.p4reduce : String(Number(source.p4reduce) * flapUnitFactor),
    closing: source.closing == null ? DEFAULT_FORM.closing : String(Number(source.closing) * flapUnitFactor),
    paste: source.paste == null ? DEFAULT_FORM.paste : String(Number(source.paste) * flapUnitFactor),
    autoFlapDefaults,
  };
};

const n = (form, id) => {
  const value = Math.max(0, Number(form[id]) || 0);
  if ([...dimensionKeys, ...flapKeys].includes(id) && form.dimensionUnit === 'inch') return value * 25.4;
  return value;
};

const lineWidthPt = (form) => `${Math.max(0.1, n(form, 'outlineWidth'))}pt`;
const fmt2 = (value) => Number(value.toFixed(2)).toString();
const fmtInput = (value, unit) => Number(value.toFixed(unit === 'inch' ? 6 : 3)).toString();
const dimLabel = (value) => `${fmt2(value)} mm`;
const line = (x1, y1, x2, y2, kind = 'cut') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${kind}"/>`;
const rect = (x, y, width, height, kind = 'cut', fill = 'none') => `<rect x="${x}" y="${y}" width="${width}" height="${height}" class="${kind}" fill="${fill}"/>`;
const txt = (x, y, value, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="dim">${value}</text>`;
const txtRot90 = (x, y, value) => `<text x="${x}" y="${y}" text-anchor="middle" class="dim" transform="rotate(-90 ${x} ${y})">${value}</text>`;

const currentSvgCss = (form) => {
  const size = Math.max(4, Math.min(36, Number(form.labelFontSize) || 4));
  return `<defs><marker id="heightArrow" markerWidth="3" markerHeight="3" refX="1.5" refY="1.5" orient="auto-start-reverse"><path d="M 0 0 L 3 1.5 L 0 3 Z" fill="#000"/></marker></defs><style>.cut,.fold,.paste{stroke:#000;stroke-width:${lineWidthPt(form)};stroke-dasharray:none;fill:none;stroke-linecap:butt;stroke-linejoin:miter}.dim,.small{font-family:${form.labelFont};font-size:${size}pt;fill:#000}</style>`;
};

const makeNet = (form) => {
  const L = n(form, 'L');
  const W = n(form, 'W');
  const H = n(form, 'H');
  const T = n(form, 'top');
  const B = T;
  const P = n(form, 'paste');
  const fourFlaps = form.flapArrangement === 'four';
  const C = fourFlaps ? 0 : n(form, 'closing');
  if (!L || !W || !H) throw new Error('Length, width, and height must be greater than zero.');

  const p4reduce = n(form, 'p4reduce');
  const widths = [L, W, L, Math.max(0, W - p4reduce)];
  const bodyW = widths.reduce((total, width) => total + width, 0);
  const topExtra = T + C;
  const totalH = topExtra + H + B + C;
  const y0 = topExtra;
  let panels = `<path class="cut" d="M 0 ${y0} L ${bodyW} ${y0} L ${bodyW} ${y0 + H} L 0 ${y0 + H} Z"/>`;
  let folds = '';
  let x = 0;

  widths.forEach((width, index) => {
    if (index > 0) folds += line(x, y0, x, y0 + H, 'fold');
    const centerX = x + width / 2;
    const centerY = y0 + H / 2;
    panels += `<text x="${centerX}" y="${centerY}" text-anchor="middle" class="dim">${dimLabel(width)}</text>`;
    if (index === 2) {
      const arrowX = x + width - 4;
      panels += `<line x1="${arrowX}" y1="${y0 + 3}" x2="${arrowX}" y2="${y0 + H - 3}" stroke="#000" stroke-width="${lineWidthPt(form)}" marker-start="url(#heightArrow)" marker-end="url(#heightArrow)"/><text x="${arrowX - 2}" y="${centerY}" text-anchor="middle" class="dim" transform="rotate(-90 ${arrowX - 2} ${centerY})">${dimLabel(H)}</text>`;
    }
    x += width;
  });

  if (P > 0) {
    panels += `<path class="paste" d="M 0 ${y0} L ${-P} ${y0 + 5} L ${-P} ${y0 + H - 5} L 0 ${y0 + H} Z"/>`;
    folds += line(0, y0, 0, y0 + H, 'fold');
    panels += txtRot90(-P / 2, y0 + H / 2, dimLabel(P));
  }

  const flapPanels = fourFlaps ? [0, L + W] : [0];
  if (T > 0) {
    flapPanels.forEach((baseX) => {
      panels += rect(baseX, y0 - T, L, T);
      folds += line(baseX, y0, baseX + L, y0, 'fold');
      panels += txt(baseX + L / 2, y0 - T / 2, `${dimLabel(L)} x ${dimLabel(T)}`);
    });
  }

  const bottomPanels = fourFlaps ? [0, L + W] : [L + W];
  if (B > 0) {
    bottomPanels.forEach((baseX) => {
      panels += rect(baseX, y0 + H, L, B);
      folds += line(baseX, y0 + H, baseX + L, y0 + H, 'fold');
      panels += txt(baseX + L / 2, y0 + H + B / 2, `${dimLabel(L)} x ${dimLabel(B)}`);
    });
  }

  if (C > 0) {
    panels += rect(0, y0 - T - C, L, C, 'paste');
    folds += line(0, y0 - T, L, y0 - T, 'fold');
    panels += txt(L / 2, y0 - T - C / 2, `Closing ${dimLabel(C)}`);
    const baseX = L + W;
    panels += rect(baseX, y0 + H + B, L, C, 'paste');
    folds += line(baseX, y0 + H + B, baseX + L, y0 + H + B, 'fold');
    panels += txt(baseX + L / 2, y0 + H + B + C / 2, `Closing ${dimLabel(C)}`);
  }

  const viewW = bodyW + P;
  const svgCss = currentSvgCss(form);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" viewBox="${-P} 0 ${viewW} ${totalH}" width="${viewW}mm" height="${totalH}mm">${svgCss}${panels}${folds}</svg>`;
  return { L, W, H, T, B, C, P, fourFlaps, widths, bodyW, totalH, svg };
};

const pack = (form, net) => {
  const cols = Math.max(1, Math.floor(n(form, 'cols') || 1));
  const rows = Math.max(1, Math.floor(n(form, 'rows') || 1));
  const interlock = form.nest === 'interlock';
  const pitchX = net.bodyW + net.P;
  const pitchY = interlock ? net.H + net.B + net.C : net.totalH;
  const items = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) items.push({ x: col * pitchX, y: row * pitchY });
  }
  const minX = -net.P;
  const maxX = (cols - 1) * pitchX + net.bodyW;
  const minY = 0;
  const maxY = (rows - 1) * pitchY + net.totalH;
  return {
    items,
    cols,
    rows,
    pitchX,
    pitchY,
    minX,
    maxX,
    minY,
    maxY,
    outputW: maxX - minX,
    outputH: maxY - minY,
  };
};

const rotatedDieline = (net, x, y, rotate180 = false) => {
  let inner = net.svg.slice(net.svg.indexOf('>') + 1, net.svg.lastIndexOf('</svg>'));
  if (rotate180) {
    inner = inner.replace(/<text\b([^>]*)>/g, (tag, attrs) => {
      const xMatch = attrs.match(/\bx="([^"]+)"/);
      const yMatch = attrs.match(/\by="([^"]+)"/);
      if (!xMatch || !yMatch) return tag;
      const centerX = Number(xMatch[1]);
      const centerY = Number(yMatch[1]);
      const existing = attrs.match(/\btransform="([^"]*)"/);
      const counter = `rotate(180 ${centerX} ${centerY})`;
      const updated = existing
        ? attrs.replace(existing[0], `transform="${counter} ${existing[1]}"`)
        : `${attrs} transform="${counter}"`;
      return `<text${updated}>`;
    });
  }
  const transform = rotate180
    ? `translate(${x + net.bodyW},${y + net.totalH}) scale(-1,-1)`
    : `translate(${x + net.P},${y})`;
  return `<g transform="${transform}">${inner}</g>`;
};

const buildLayout = (form, zoom = 1) => {
  const net = makeNet(form);
  const packed = pack(form, net);
  const sheetWidth = Number(packed.outputW.toFixed(6));
  const sheetHeight = Number(packed.outputH.toFixed(6));
  let content = currentSvgCss(form) + rect(0, 0, sheetWidth, sheetHeight, 'cut', '#fff');
  packed.items.forEach((item, index) => {
    const x = item.x;
    const y = item.y;
    const keepUniversalStraight = net.fourFlaps && packed.rows >= 2 && form.nest === 'rows';
    const keepOptionOneInterlock = !net.fourFlaps && packed.cols === 1 && packed.rows >= 2 && form.nest === 'interlock';
    const keepPastingFlapsAligned = keepUniversalStraight || keepOptionOneInterlock;
    const rotateBox = !keepPastingFlapsAligned && (index === 1 || index === 3);
    content += rotatedDieline(net, x, y, rotateBox);
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" viewBox="0 0 ${sheetWidth} ${sheetHeight}" width="${sheetWidth}mm" height="${sheetHeight}mm" style="width:${zoom * 100}%;max-width:none;height:auto">${content}</svg>`;
  const boxWidth = packed.maxX - packed.minX;
  const boxHeight = packed.maxY - packed.minY;
  return {
    svg,
    width: sheetWidth,
    height: sheetHeight,
    stats: [
      [String(packed.items.length), 'Layouts'],
      [`${packed.cols} across x ${packed.rows} down`, 'Box ups'],
      [`${packed.pitchX.toFixed(1)} mm / ${(packed.pitchX / 25.4).toFixed(2)} in`, 'Horizontal pitch'],
      [`${packed.pitchY.toFixed(1)} mm / ${(packed.pitchY / 25.4).toFixed(2)} in`, 'Vertical pitch'],
      [`${boxWidth.toFixed(2)} x ${boxHeight.toFixed(2)} mm`, 'Dieline size'],
    ],
  };
};

const NumberField = ({ label, value, onChange, min = 0, step = 'any', disabled = false }) => (
  <label className="block text-sm font-semibold text-gray-200">
    <span className="mb-1 block">{label}</span>
    <input type="number" min={min} step={step} value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className={`${inputClass} disabled:cursor-not-allowed disabled:opacity-50`} />
  </label>
);

const SelectField = ({ label, value, onChange, children }) => (
  <label className="block text-sm font-semibold text-gray-200">
    <span className="mb-1 block">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>{children}</select>
  </label>
);

const BoxLayoutDesigner = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => normalizeForm(readBoxLayoutStore().draft));
  const [saveName, setSaveName] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [printReady, setPrintReady] = useState(false);
  const [status, setStatus] = useState('Ready');
  const initialized = useRef(false);
  const layout = useMemo(() => {
    try {
      return { ...buildLayout(form, zoom), error: '' };
    } catch (error) {
      return { svg: '', width: 0, height: 0, stats: [], error: error.message };
    }
  }, [form, zoom]);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return undefined;
    }
    const timer = window.setTimeout(() => {
      try {
        saveBoxLayoutDraft(form);
        setStatus(`Draft saved automatically · ${new Date().toLocaleTimeString()}`);
      } catch (error) {
        setStatus('Could not save the draft in this browser profile.');
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [form]);

  useEffect(() => {
    const project = location.state?.boxLayoutProject;
    if (!project) return;
    setForm(normalizeForm(project.data));
    setStatus(`Project loaded · ${project.name}`);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    if (!printReady) return undefined;
    const finishPrint = () => setPrintReady(false);
    window.addEventListener('afterprint', finishPrint);
    const fallback = window.setTimeout(finishPrint, 120000);
    return () => {
      window.removeEventListener('afterprint', finishPrint);
      window.clearTimeout(fallback);
    };
  }, [printReady]);

  const update = (key, value) => setForm((current) => {
    const next = { ...current, [key]: value };
    if (key === 'W') {
      const width = Number(value) || 0;
      const halfMillimeter = current.dimensionUnit === 'inch' ? 0.5 / 25.4 : 0.5;
      if (current.autoFlapDefaults.top) {
        next.top = width > 0 ? fmtInput(Math.max(0, width - halfMillimeter), current.dimensionUnit) : '0';
      }
      if (current.autoFlapDefaults.p4reduce) {
        next.p4reduce = width > 0 ? fmtInput(halfMillimeter, current.dimensionUnit) : '0';
      }
    }
    if (key === 'top' || key === 'p4reduce') {
      next.autoFlapDefaults = { ...current.autoFlapDefaults, [key]: false };
    }
    return next;
  });

  const changeUnit = (nextUnit) => {
    setForm((current) => {
      const oldUnit = current.dimensionUnit;
      if (oldUnit === nextUnit) return current;
      const factor = oldUnit === 'mm' && nextUnit === 'inch' ? 1 / 25.4 : 25.4;
      return {
        ...current,
        dimensionUnit: nextUnit,
        ...Object.fromEntries([...dimensionKeys, ...flapKeys].map((key) => {
          const value = current[key];
          if (value === '' || !Number.isFinite(Number(value))) return [key, value];
          return [key, fmtInput(Number(value) * factor, nextUnit)];
        })),
      };
    });
  };

  const reset = () => {
    setForm({ ...DEFAULT_FORM });
    setZoom(1);
    setStatus('Layout settings reset.');
  };

  const printLayout = () => {
    if (!layout.svg) return;
    setPrintReady(true);
    window.setTimeout(() => window.print(), 150);
  };

  const exportSvg = () => {
    if (!layout.svg) return;
    const blob = new Blob([layout.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'box-layout.svg';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const saveProject = (event) => {
    event.preventDefault();
    if (!saveName.trim()) return;
    try {
      saveBoxLayoutProject(saveName, form);
      setStatus(`Project saved · ${saveName.trim()}`);
      setShowSaveDialog(false);
      setSaveName('');
    } catch (error) {
      setStatus('Could not save this project. Check available browser storage.');
    }
  };

  return (
    <main className="box-layout-root h-[calc(100vh-4rem)] overflow-y-auto px-4 pb-24 pt-20 text-left text-white sm:px-6">
      <style>{`
        .box-layout-preview svg{display:block;margin:0 auto;background:#fff}
        .box-layout-print-area{display:none}
        @media print{
          @page{size:${layout.width || 210}mm ${layout.height || 297}mm;margin:0}
          html,body,#root{width:auto!important;height:auto!important;overflow:visible!important;background:#fff!important}
          .App,.box-layout-root{width:auto!important;height:auto!important;min-height:0!important;overflow:visible!important}
          body *{visibility:hidden!important}
          .box-layout-print-area,.box-layout-print-area *{visibility:visible!important}
          .box-layout-print-area{display:block!important;position:absolute!important;left:0!important;top:0!important;width:${layout.width || 210}mm!important;height:${layout.height || 297}mm!important;overflow:visible!important;background:#fff!important;color:#000!important}
          .box-layout-print-area svg{display:block!important;width:${layout.width || 210}mm!important;height:${layout.height || 297}mm!important;max-width:none!important;max-height:none!important;margin:0!important}
        }
      `}</style>
      <div className="mx-auto max-w-7xl">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-amber-300">Box Layout Designer</h1>
            <p className="mt-1 text-sm text-gray-300">Create box dielines, arrange box ups, and print or export the exact layout.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setShowSaveDialog(true)} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>Save project</button>
            <button type="button" onClick={() => navigate('/box_layout_data')} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Saved layouts</button>
          </div>
        </div>

        <p role="status" className="mb-3 rounded-lg border border-white/10 bg-slate-700 px-4 py-2 text-sm text-gray-200">{status}</p>
        <div className="grid items-start gap-4 xl:grid-cols-[340px_minmax(0,1fr)]">
          <section className="rounded-xl border border-white/10 bg-slate-700/80 p-4 shadow-lg">
            <div className="mb-4 border-b border-white/10 pb-3">
              <h2 className="text-lg font-semibold text-amber-200">Box dimensions</h2>
              <SelectField label="Enter dimensions and flap allowances in" value={form.dimensionUnit} onChange={changeUnit}>
                <option value="mm">Millimetres (mm)</option><option value="inch">Inches (in)</option>
              </SelectField>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <NumberField label={`Length (${form.dimensionUnit})`} value={form.L} onChange={(value) => update('L', value)} min="0.01" />
                <NumberField label={`Width (${form.dimensionUnit})`} value={form.W} onChange={(value) => update('W', value)} min="0.01" />
              </div>
              <div className="mt-3"><NumberField label={`Height (${form.dimensionUnit})`} value={form.H} onChange={(value) => update('H', value)} min="0.01" /></div>
            </div>

            <div className="mb-4 border-b border-white/10 pb-3">
              <h2 className="mb-2 text-lg font-semibold text-amber-200">Layout</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField label="Box arrangement" value={form.nest} onChange={(value) => update('nest', value)}>
                  <option value="interlock">Vertical interlock (3rd panel notch)</option><option value="rows">Straight rows</option>
                </SelectField>
                <SelectField label="Flap arrangement" value={form.flapArrangement} onChange={(value) => update('flapArrangement', value)}>
                  <option value="two">Option 1: Two flaps with closing flaps</option><option value="four">Option 2: Universal (four main flaps)</option>
                </SelectField>
              </div>
            </div>

            <div className="mb-4 border-b border-white/10 pb-3">
              <h2 className="mb-2 text-lg font-semibold text-amber-200">Flaps and allowances</h2>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <NumberField label={`Top and bottom flaps (${form.dimensionUnit})`} value={form.top} onChange={(value) => update('top', value)} />
                <NumberField label={`4th panel reduction (${form.dimensionUnit})`} value={form.p4reduce} onChange={(value) => update('p4reduce', value)} />
                <NumberField label={`Closing flap (${form.dimensionUnit})`} value={form.closing} onChange={(value) => update('closing', value)} disabled={form.flapArrangement === 'four'} />
                <NumberField label={`Pasting flap (${form.dimensionUnit})`} value={form.paste} onChange={(value) => update('paste', value)} />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-gray-300">{form.flapArrangement === 'four' ? 'Four main flaps are placed above and below both length panels. Closing flaps are removed.' : 'Two main flaps are placed on panels 1 and 3, with closing extensions. The pasting flap is attached to the first length panel.'}</p>
            </div>

            <div className="mb-4 border-b border-white/10 pb-3">
              <h2 className="mb-2 text-lg font-semibold text-amber-200">Box ups</h2>
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Boxes horizontally" value={form.cols} onChange={(value) => update('cols', value)} min="0" step="1" />
                <NumberField label="Boxes vertically" value={form.rows} onChange={(value) => update('rows', value)} min="0" step="1" />
              </div>
              <div className="mt-3"><NumberField label="Outline width (pt)" value={form.outlineWidth} onChange={(value) => update('outlineWidth', value)} min="0.1" step="0.1" /></div>
            </div>

            <div>
              <h2 className="mb-2 text-lg font-semibold text-amber-200">Layout text</h2>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Font" value={form.labelFont} onChange={(value) => update('labelFont', value)}>{FONTS.map((font) => <option key={font} value={font}>{font}</option>)}</SelectField>
                <NumberField label="Font size (pt)" value={form.labelFontSize} onChange={(value) => update('labelFontSize', value)} min="4" max="36" step="0.5" />
              </div>
              <button type="button" onClick={reset} className={`${buttonClass} mt-3 bg-slate-600 text-white hover:bg-slate-500`}>Reset settings</button>
            </div>
          </section>

          <section className="min-w-0 rounded-xl border border-white/10 bg-slate-700/80 p-4 shadow-lg">
            <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
              <div><h2 className="text-lg font-semibold text-amber-200">Box ups preview</h2><p className="mt-1 text-sm text-gray-300">The SVG updates as you change the dimensions and allowances.</p></div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={!layout.svg} onClick={printLayout} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50`}>Export PDF / Print</button>
                <button type="button" disabled={!layout.svg} onClick={exportSvg} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500 disabled:opacity-50`}>Export SVG</button>
              </div>
            </div>
            {layout.error ? (
              <div className="flex min-h-80 items-center justify-center rounded-lg border border-red-400/30 bg-red-950/30 p-6 text-center text-red-200">{layout.error}</div>
            ) : (
              <>
                <div className="mb-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {layout.stats.map(([value, label]) => <div key={label} className="rounded-lg bg-slate-800 px-3 py-2 text-xs text-gray-300"><strong className="block text-base text-amber-200">{value}</strong>{label}</div>)}
                </div>
                <div className="mb-3 flex items-center gap-2">
                  <button type="button" onClick={() => setZoom((value) => Math.max(0.3, value - 0.1))} aria-label="Zoom out" className={`${buttonClass} bg-slate-600 px-3 text-white hover:bg-slate-500`}>−</button>
                  <button type="button" onClick={() => setZoom(1)} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Fit page</button>
                  <button type="button" onClick={() => setZoom((value) => Math.min(3, value + 0.1))} aria-label="Zoom in" className={`${buttonClass} bg-slate-600 px-3 text-white hover:bg-slate-500`}>+</button>
                  <span className="min-w-12 text-sm text-gray-200">{Math.round(zoom * 100)}%</span>
                </div>
                <div className="box-layout-preview min-h-96 overflow-auto rounded-lg border border-slate-300 bg-slate-50 p-3" dangerouslySetInnerHTML={{ __html: layout.svg }} />
                <p className="mt-3 text-xs leading-relaxed text-gray-300">Exported SVG and PDF page dimensions are in millimetres. For full-size PDF output, choose 100% / Actual size and turn off printer margins and headers. Check die and crease clearances before production.</p>
              </>
            )}
          </section>
        </div>
      </div>

      {showSaveDialog && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="box-layout-save-title">
        <form onSubmit={saveProject} className="w-full max-w-md rounded-xl border border-white/10 bg-slate-800 p-5 shadow-2xl">
          <h2 id="box-layout-save-title" className="text-lg font-bold text-amber-200">Save box layout project</h2>
          <label className="mt-4 block text-sm font-semibold text-gray-200">Project name<input autoFocus value={saveName} onChange={(event) => setSaveName(event.target.value)} className={`${inputClass} mt-1`} placeholder="For example: 55 x 27 x 85 box" /></label>
          <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setShowSaveDialog(false)} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Cancel</button><button type="submit" disabled={!saveName.trim()} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50`}>Save</button></div>
        </form>
      </div>}

      <div className="box-layout-print-area">{printReady && layout.svg ? <div dangerouslySetInnerHTML={{ __html: layout.svg.replace(/style="[^"]*"/, 'style="width:100%;max-width:none;height:100%"') }} /> : null}</div>
    </main>
  );
};

export default BoxLayoutDesigner;

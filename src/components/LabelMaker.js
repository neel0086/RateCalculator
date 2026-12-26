import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  readLabelMakerStore,
  saveLabelMakerDraft,
  saveLabelMakerProject,
} from '../utils/labelMakerStorage';

const FIELD_FORMATS = [
  { key: 'name', label: 'Name / Company', size: 14, weight: 'bold' },
  { key: 'address', label: 'Address', size: 10, weight: 'normal' },
  { key: 'item', label: 'Item', size: 11, weight: 'bold' },
  { key: 'book', label: 'Book number', size: 10, weight: 'bold' },
  { key: 'number', label: 'Number range', size: 12, weight: 'bold' },
];

const FONTS = [
  ['Arial', 'Arial, Helvetica, sans-serif'],
  ['Verdana', 'Verdana, Geneva, sans-serif'],
  ['Times New Roman', "'Times New Roman', Times, serif"],
  ['Georgia', 'Georgia, serif'],
  ['Courier New', "'Courier New', Courier, monospace"],
  ['Tahoma', 'Tahoma, Geneva, sans-serif'],
  ['Trebuchet MS', "'Trebuchet MS', sans-serif"],
];

const DEFAULT_DATA = {
  name: '',
  address: '',
  item: '',
  count: 50,
  start: 1,
  rangePreset: '50',
  customPer: 50,
  pageSize: 'a4',
  orientation: 'portrait',
  labelRotation: '0',
  labelsPerPage: 10,
  pageWidth: 210,
  pageHeight: 297,
  labelWidth: 95,
  labelHeight: 55,
  styles: Object.fromEntries(FIELD_FORMATS.map(({ key, size, weight }) => [key, {
    font: FONTS[0][1],
    size,
    weight,
    italic: false,
    align: 'center',
  }])),
};

const labelClass = 'mb-1 block text-sm font-semibold text-gray-200';
const inputClass = 'smart-rate-input block w-full rounded-md border px-3 py-2 text-sm text-gray-900 focus:outline-none';
const buttonClass = 'rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400';

const normalizeData = (data) => ({
  ...DEFAULT_DATA,
  ...(data || {}),
  styles: Object.fromEntries(FIELD_FORMATS.map(({ key }) => [
    key,
    { ...DEFAULT_DATA.styles[key], ...(data?.styles?.[key] || {}) },
  ])),
});

const getPageDimensions = (data) => {
  const baseWidth = data.pageSize === 'half' ? 148.5 : data.pageSize === 'custom' ? Math.max(80, Number(data.pageWidth) || 210) : 210;
  const baseHeight = data.pageSize === 'half' ? 210 : data.pageSize === 'custom' ? Math.max(80, Number(data.pageHeight) || 297) : 297;
  return data.orientation === 'landscape'
    ? { width: Math.max(baseWidth, baseHeight), height: Math.min(baseWidth, baseHeight) }
    : { width: Math.min(baseWidth, baseHeight), height: Math.max(baseWidth, baseHeight) };
};

const getLabelLayout = (data) => {
  const { width, height } = getPageDimensions(data);
  const rotated = ['90', '270'].includes(String(data.labelRotation));
  const faceWidth = Math.max(10, Math.min(1000, Number(data.labelWidth) || 95));
  const faceHeight = Math.max(10, Math.min(1000, Number(data.labelHeight) || 55));
  const labelWidth = rotated ? faceHeight : faceWidth;
  const labelHeight = rotated ? faceWidth : faceHeight;
  const columns = Math.max(1, Math.floor(width / labelWidth));
  const rows = Math.max(1, Math.floor(height / labelHeight));
  const capacity = columns * rows;
  const perPage = Math.max(1, Math.floor(Number(data.labelsPerPage) || 1));
  const layoutColumns = Math.min(columns, perPage);
  return {
    width,
    height,
    faceWidth,
    faceHeight,
    labelWidth,
    labelHeight,
    capacity,
    perPage,
    layoutColumns,
    layoutRows: Math.ceil(perPage / Math.max(1, layoutColumns)),
  };
};

const formatNumber = (value) => Number(value).toLocaleString('en-IN');

const LabelMaker = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => normalizeData(readLabelMakerStore().draft));
  const [saveName, setSaveName] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [previewPage, setPreviewPage] = useState(0);
  const [printReady, setPrintReady] = useState(false);
  const [status, setStatus] = useState('Ready');
  const initialized = useRef(false);
  const touchStartX = useRef(null);
  const previewViewport = useRef(null);
  const [previewViewportWidth, setPreviewViewportWidth] = useState(0);

  const layout = useMemo(() => getLabelLayout(form), [form]);
  const requestedCount = Math.floor(Number(form.count) || 1);
  const count = Number.isFinite(requestedCount) ? Math.max(1, requestedCount) : 1;
  const start = Math.max(0, Math.floor(Number(form.start) || 0));
  const numbersPerLabel = form.rangePreset === 'custom'
    ? Math.max(1, Math.floor(Number(form.customPer) || 1))
    : Number(form.rangePreset);
  const pages = Math.ceil(count / layout.perPage);
  const pageWidthPx = layout.width * (96 / 25.4);
  const pageHeightPx = layout.height * (96 / 25.4);
  const previewScale = previewViewportWidth
    ? Math.min(1, Math.max(0.1, (previewViewportWidth - 16) / pageWidthPx))
    : 1;

  useEffect(() => {
    setPreviewPage((current) => Math.min(current, Math.max(0, pages - 1)));
  }, [pages]);

  useEffect(() => {
    const element = previewViewport.current;
    if (!element) return undefined;
    const updateWidth = () => setPreviewViewportWidth(element.clientWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      return undefined;
    }
    const timer = window.setTimeout(() => {
      try {
        saveLabelMakerDraft(form);
        setStatus(`Draft saved automatically · ${new Date().toLocaleTimeString()}`);
      } catch (error) {
        setStatus('Could not save the draft in this browser profile.');
      }
    }, 600);
    return () => window.clearTimeout(timer);
  }, [form]);

  useEffect(() => {
    const project = location.state?.labelProject;
    if (!project) return;
    setForm(normalizeData(project.data));
    setStatus(`Project loaded · ${project.name}`);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const updateField = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const updateStyle = (key, field, value) => setForm((current) => ({
    ...current,
    styles: { ...current.styles, [key]: { ...current.styles[key], [field]: value } },
  }));

  const changePageLayout = (field, value) => {
    updateField(field, value);
  };

  const clearForm = () => {
    setForm(normalizeData(DEFAULT_DATA));
    setPrintReady(false);
    setStatus('Label fields cleared.');
  };

  const printLabels = () => {
    setPrintReady(true);
    window.setTimeout(() => window.print(), 150);
  };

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

  const handleSaveProject = (event) => {
    event.preventDefault();
    if (!saveName.trim()) return;
    try {
      saveLabelMakerProject(saveName, form);
      setStatus(`Project saved · ${saveName.trim()}`);
      setShowSaveDialog(false);
      setSaveName('');
    } catch (error) {
      setStatus('Could not save this project. Check available browser storage.');
    }
  };

  const renderLabel = (index) => {
    const fields = [
      ['name', form.name],
      ['address', form.address],
      ['item', form.item],
      ['book', `Book No. ${index + 1}`],
      ['number', `${formatNumber(start + index * numbersPerLabel)} – ${formatNumber(start + (index + 1) * numbersPerLabel - 1)}`],
    ];
    const rotation = Number(form.labelRotation) || 0;
    return (
      <article key={index} className={`label-maker-label rotation-${rotation}`} style={{ width: `${layout.labelWidth}mm`, height: `${layout.labelHeight}mm` }}>
        <div className="label-maker-face" style={{ width: `${layout.faceWidth}mm`, height: `${layout.faceHeight}mm` }}>
          {fields.map(([key, value]) => {
            const style = form.styles[key];
            return (
              <div key={key} className={`label-maker-field label-maker-field-${key}`} style={{
                fontFamily: style.font,
                fontSize: `${style.size}pt`,
                fontWeight: style.weight === 'bold' ? 700 : 400,
                fontStyle: style.italic ? 'italic' : 'normal',
                textAlign: style.align,
              }}>{value}</div>
            );
          })}
        </div>
      </article>
    );
  };

  const renderPage = (pageIndex, isPrintPage = false) => {
    const first = pageIndex * layout.perPage;
    const last = Math.min(first + layout.perPage, count);
    return (
      <section key={pageIndex} className={`label-maker-sheet${isPrintPage ? ' label-maker-print-sheet' : ''}`} style={{
        width: `${layout.width}mm`,
        height: `${layout.height}mm`,
        gridTemplateColumns: `repeat(${layout.layoutColumns}, ${layout.labelWidth}mm)`,
        gridTemplateRows: `repeat(${layout.layoutRows}, ${layout.labelHeight}mm)`,
      }}>
        {Array.from({ length: last - first }, (_, offset) => renderLabel(first + offset))}
      </section>
    );
  };

  const renderPages = () => Array.from({ length: pages }, (_, pageIndex) => renderPage(pageIndex, true));

  const handlePreviewTouchEnd = (event) => {
    if (touchStartX.current == null) return;
    const deltaX = event.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) < 45) return;
    setPreviewPage((current) => Math.max(0, Math.min(pages - 1, current + (deltaX < 0 ? 1 : -1))));
  };

  return (
    <div className="label-maker-print-root h-[calc(100vh-4rem)] overflow-y-auto px-4 pb-24 pt-20 text-left text-white sm:px-6">
      <style>{`
        .label-maker-sheet{display:grid;justify-content:center;align-content:center;margin:0 auto 18px;background:white;box-shadow:0 2px 14px #0003;page-break-after:always;break-after:page;color:#111}
        .label-maker-preview-page{position:relative;margin:0 auto;overflow:hidden}
        .label-maker-label{position:relative;overflow:visible}
        .label-maker-face{border:.25mm solid #9aa8ba;padding:4mm 5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;transform-origin:center center;background:white;color:#111}
        .rotation-90,.rotation-270{width:55mm;height:95mm}
        .rotation-0,.rotation-180{width:95mm;height:55mm}
        .rotation-90 .label-maker-face,.rotation-270 .label-maker-face{position:absolute;left:50%;top:50%}
        .rotation-90 .label-maker-face{transform:translate(-50%,-50%) rotate(90deg)}
        .rotation-180 .label-maker-face{transform:rotate(180deg)}
        .rotation-270 .label-maker-face{transform:translate(-50%,-50%) rotate(270deg)}
        .label-maker-field{display:block;width:100%;white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.2;min-height:0}
        .label-maker-field:empty{display:none}.label-maker-field-number{margin-top:1mm}
        .label-maker-print-area{display:none}
        @media print{
          @page{size:${layout.width}mm ${layout.height}mm;margin:0}
          html,body,#root{width:auto!important;height:auto!important;overflow:visible!important;background:#fff!important}
          .App,.label-maker-print-root{width:auto!important;height:auto!important;min-height:0!important;overflow:visible!important}
          body *{visibility:hidden!important}
          .label-maker-print-area,.label-maker-print-area *{visibility:visible!important}
          .label-maker-print-area{display:block!important;position:absolute!important;left:0!important;top:0!important;width:auto!important;height:auto!important;overflow:visible!important;background:#fff!important;color:#000!important}
          .label-maker-print-sheet{margin:0;box-shadow:none;page-break-after:always;break-after:page}
          .label-maker-print-sheet:last-child{page-break-after:auto;break-after:auto}
        }
      `}</style>

      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-amber-300">Label Maker</h1>
            <p className="mt-1 text-sm text-gray-300">Default label size: 95 × 55 mm · adjust the dimensions, numbering, layout, and field typography.</p>
          </div>
          <p className="text-xs text-gray-300" role="status">{status}</p>
        </div>

        <section className="mb-5 rounded-xl border border-white/10 bg-slate-700/80 p-4 shadow-lg sm:p-5">
          <h2 className="mb-4 border-b border-white/10 pb-2 text-lg font-semibold text-amber-200">Label content</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div><label className={labelClass} htmlFor="label-name">Name / Company</label><input id="label-name" className={inputClass} value={form.name} onChange={(event) => updateField('name', event.target.value)} placeholder="Enter name or company" /></div>
            <div><label className={labelClass} htmlFor="label-count">Number of labels</label><input id="label-count" className={inputClass} type="number" min="1" value={form.count} onChange={(event) => updateField('count', event.target.value)} /></div>
            <div className="md:col-span-2"><label className={labelClass} htmlFor="label-address">Address</label><textarea id="label-address" className={`${inputClass} min-h-20 resize-y`} value={form.address} onChange={(event) => updateField('address', event.target.value)} placeholder="Enter address" /></div>
            <div className="md:col-span-2"><label className={labelClass} htmlFor="label-item">Item (appears below address)</label><input id="label-item" className={inputClass} value={form.item} onChange={(event) => updateField('item', event.target.value)} placeholder="Enter item / product details" /></div>
            <div><label className={labelClass} htmlFor="label-start">Starting number</label><input id="label-start" className={inputClass} type="number" min="0" value={form.start} onChange={(event) => updateField('start', event.target.value)} /></div>
            <div><label className={labelClass} htmlFor="label-range">Number range per label</label><select id="label-range" className={inputClass} value={form.rangePreset} onChange={(event) => updateField('rangePreset', event.target.value)}><option value="50">50 numbers</option><option value="100">100 numbers</option><option value="custom">Custom range</option></select></div>
            {form.rangePreset === 'custom' && <div><label className={labelClass} htmlFor="label-custom-range">Custom numbers per label</label><input id="label-custom-range" className={inputClass} type="number" min="1" value={form.customPer} onChange={(event) => updateField('customPer', event.target.value)} /></div>}
            <div><label className={labelClass} htmlFor="label-page-size">Page size</label><select id="label-page-size" className={inputClass} value={form.pageSize} onChange={(event) => changePageLayout('pageSize', event.target.value)}><option value="a4">A4 (210 × 297 mm)</option><option value="half">A4 half / A5 (148.5 × 210 mm)</option><option value="custom">Custom page size</option></select></div>
            <div><label className={labelClass} htmlFor="label-orientation">Page orientation</label><select id="label-orientation" className={inputClass} value={form.orientation} onChange={(event) => changePageLayout('orientation', event.target.value)}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></div>
            <div><label className={labelClass} htmlFor="label-width">Label width (mm)</label><input id="label-width" className={inputClass} type="number" min="10" max="1000" step="0.1" value={form.labelWidth} onChange={(event) => changePageLayout('labelWidth', event.target.value)} /></div>
            <div><label className={labelClass} htmlFor="label-height">Label height (mm)</label><input id="label-height" className={inputClass} type="number" min="10" max="1000" step="0.1" value={form.labelHeight} onChange={(event) => changePageLayout('labelHeight', event.target.value)} /></div>
            {form.pageSize === 'custom' && <div className="grid grid-cols-2 gap-3 md:col-span-2"><div><label className={labelClass} htmlFor="label-page-width">Page width (mm)</label><input id="label-page-width" className={inputClass} type="number" min="80" max="1000" value={form.pageWidth} onChange={(event) => changePageLayout('pageWidth', event.target.value)} /></div><div><label className={labelClass} htmlFor="label-page-height">Page height (mm)</label><input id="label-page-height" className={inputClass} type="number" min="80" max="1000" value={form.pageHeight} onChange={(event) => changePageLayout('pageHeight', event.target.value)} /></div></div>}
            <div><label className={labelClass} htmlFor="label-rotation">Label content rotation</label><select id="label-rotation" className={inputClass} value={form.labelRotation} onChange={(event) => changePageLayout('labelRotation', event.target.value)}><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></div>
            <div><label className={labelClass} htmlFor="label-per-page">Labels per page</label><input id="label-per-page" className={inputClass} type="number" min="1" step="1" value={form.labelsPerPage} onChange={(event) => updateField('labelsPerPage', event.target.value)} /></div>
            {Number(form.labelsPerPage) > layout.capacity && <p className="text-xs text-amber-200 md:col-span-2">The selected number exceeds the physical capacity of this page and may extend past its edges.</p>}
          </div>
        </section>

        <section className="mb-5 rounded-xl border border-white/10 bg-slate-700/80 p-4 shadow-lg sm:p-5">
          <h2 className="text-lg font-semibold text-amber-200">Field formatting</h2>
          <p className="mb-4 text-sm text-gray-300">Set font family, size, type, and alignment separately for each printed field.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {FIELD_FORMATS.map(({ key, label }) => (
              <div key={key} className="min-w-0 rounded-lg border border-white/10 bg-slate-800/80 p-3">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-gray-100">{label}</h3>
                <div className="space-y-2.5">
                  <div><label className={labelClass} htmlFor={`label-${key}-font`}>Font family</label><select id={`label-${key}-font`} className={inputClass} value={form.styles[key].font} onChange={(event) => updateStyle(key, 'font', event.target.value)}>{FONTS.map(([name, value]) => <option key={name} value={value}>{name}</option>)}</select></div>
                  <div><label className={labelClass} htmlFor={`label-${key}-size`}>Font size (pt)</label><input id={`label-${key}-size`} className={inputClass} type="number" min="1" max="100" value={form.styles[key].size} onChange={(event) => updateStyle(key, 'size', event.target.value)} /></div>
                  <div><label className={labelClass} htmlFor={`label-${key}-weight`}>Font type</label><select id={`label-${key}-weight`} className={inputClass} value={form.styles[key].weight} onChange={(event) => updateStyle(key, 'weight', event.target.value)}><option value="normal">Regular</option><option value="bold">Bold</option></select></div>
                  <div><label className={labelClass} htmlFor={`label-${key}-italic`}>Style</label><select id={`label-${key}-italic`} className={inputClass} value={form.styles[key].italic ? 'italic' : 'normal'} onChange={(event) => updateStyle(key, 'italic', event.target.value === 'italic')}><option value="normal">Normal</option><option value="italic">Italic</option></select></div>
                  <div><label className={labelClass} htmlFor={`label-${key}-align`}>Alignment</label><select id={`label-${key}-align`} className={inputClass} value={form.styles[key].align} onChange={(event) => updateStyle(key, 'align', event.target.value)}>{['left', 'center', 'right', 'justify'].map((value) => <option key={value} value={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}</select></div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-5 rounded-xl border border-white/10 bg-slate-700/80 p-4 shadow-lg sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-semibold text-amber-200">Projects and preview</h2><p className="mt-1 text-sm text-gray-300">{count} labels · {pages} page(s) · {layout.perPage} per page · {start}–{start + count * numbersPerLabel - 1} ({numbersPerLabel} per label)</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setShowSaveDialog(true)} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Save project</button>
              <button type="button" onClick={() => navigate('/label_data')} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Open Label Data</button>
              <button type="button" onClick={clearForm} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Clear</button>
              <button type="button" onClick={printLabels} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>Save as PDF / Print</button>
            </div>
          </div>
          <p className="mt-3 rounded-md bg-slate-800/80 p-3 text-xs text-gray-300">For PDF printing, choose the selected paper size, 100% / Actual size, no margins, and turn off browser headers and footers. Labels print at {layout.faceWidth} × {layout.faceHeight} mm.</p>
        </section>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm text-gray-300">
          <span>Preview · {form.orientation} · Page {layout.width} × {layout.height} mm · Label {layout.faceWidth} × {layout.faceHeight} mm · Content rotation {form.labelRotation}°</span>
          <span aria-live="polite">Page {previewPage + 1} of {pages}</span>
        </div>
        <div className="rounded-xl bg-slate-800/70 p-3">
          <div className="mb-3 flex items-center justify-center gap-3">
            <button type="button" aria-label="Previous preview page" disabled={previewPage === 0} onClick={() => setPreviewPage((page) => Math.max(0, page - 1))} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500 disabled:cursor-not-allowed disabled:opacity-40`}>← Previous</button>
            <span className="min-w-20 text-center text-sm text-gray-200">{previewPage + 1} / {pages}</span>
            <button type="button" aria-label="Next preview page" disabled={previewPage >= pages - 1} onClick={() => setPreviewPage((page) => Math.min(pages - 1, page + 1))} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500 disabled:cursor-not-allowed disabled:opacity-40`}>Next →</button>
          </div>
          <div
            ref={previewViewport}
            className="overflow-hidden touch-pan-y"
            onTouchStart={(event) => { touchStartX.current = event.changedTouches[0].clientX; }}
            onTouchEnd={handlePreviewTouchEnd}
            onTouchCancel={() => { touchStartX.current = null; }}
            aria-label="Label page preview. Swipe left or right to change pages."
          >
            <div className="label-maker-preview-page" style={{ width: `${pageWidthPx * previewScale}px`, height: `${pageHeightPx * previewScale}px` }}>
              <div style={{ zoom: previewScale }}>{renderPage(previewPage)}</div>
            </div>
          </div>
          <p className="mt-2 text-center text-xs text-gray-400">Swipe left or right to move between pages.</p>
        </div>

        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4" style={{ display: showSaveDialog ? 'flex' : 'none' }}>
          <form onSubmit={handleSaveProject} className="w-full max-w-md rounded-xl border border-white/10 bg-slate-700 p-5 shadow-2xl">
            <h2 className="mb-4 text-lg font-semibold text-amber-200">Save label project</h2>
            <label className={labelClass} htmlFor="label-project-name">Project name</label>
            <input id="label-project-name" autoFocus className={inputClass} value={saveName} onChange={(event) => setSaveName(event.target.value)} placeholder="For example, summer shipment" />
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowSaveDialog(false)} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Cancel</button><button type="submit" disabled={!saveName.trim()} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50`}>Save</button></div>
          </form>
        </div>
      </div>

      <div className="label-maker-print-area">{printReady ? renderPages() : null}</div>
    </div>
  );
};

export default LabelMaker;

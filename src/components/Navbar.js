import React, { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HiMenuAlt3, HiOutlineX } from 'react-icons/hi';
import logo from '../assets/logo.png';

const SketchPicker = lazy(() => import('react-color').then(({ SketchPicker: Picker }) => ({ default: Picker })));

const links = [
  ['Rate Calculator', '/rate_calculator', '1'],
  ['Data Search', '/data_search', '2'],
  ['Interlock Calculator', '/box_rate', '3'],
  ['Interlock Data', '/box_search', '4'],
  ['Universal Calculator', '/box_universal', '5'],
  ['Universal Data', '/box_universal_search', '6'],
  ['Corrugated Calculator', '/corrugated_calculator', '7'],
  ['Corrugated Data', '/corrugated_data', '8'],
  ['Label Maker', '/label_maker', '9'],
  ['Label Data', '/label_data', '0'],
  ['Box Layout Designer', '/box_layout_designer', null],
  ['Box Layout Data', '/box_layout_data', null],
];

const Navbar = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [navbarColor, setNavbarColor] = useState('#fde68a');
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [updateStatus, setUpdateStatus] = useState('idle');
  const [updatePercent, setUpdatePercent] = useState(0);
  const electronIpc = window.require ? window.require('electron').ipcRenderer : null;

  useEffect(() => {
    const savedColor = localStorage.getItem('navbarColor');
    if (savedColor) setNavbarColor(savedColor);
  }, []);
  useEffect(() => { localStorage.setItem('navbarColor', navbarColor); }, [navbarColor]);
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isOpen]);
  useEffect(() => {
    const handleNavigationShortcut = (event) => {
      if (!event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;

      const link = links.find(([, , shortcut]) => shortcut && shortcut === event.key);
      if (!link) return;

      event.preventDefault();
      navigate(link[1]);
      setIsOpen(false);
    };

    window.addEventListener('keydown', handleNavigationShortcut);
    return () => window.removeEventListener('keydown', handleNavigationShortcut);
  }, [navigate]);
  useEffect(() => {
    if (!electronIpc) return undefined;
    const onUpdateStatus = (_event, result) => {
      setUpdateStatus(result.status);
      if (result.percent != null) setUpdatePercent(result.percent);
    };
    electronIpc.on('update-status', onUpdateStatus);
    return () => electronIpc.removeListener('update-status', onUpdateStatus);
  }, [electronIpc]);

  const checkForUpdates = () => {
    setUpdateStatus('checking');
    electronIpc?.send('check-for-updates');
    if (!electronIpc) setUpdateStatus('unavailable');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
        aria-expanded={isOpen}
        style={{ backgroundColor: navbarColor }}
        className="fixed -left-10 top-1/2 z-[80] flex h-28 w-11 -translate-y-1/2 flex-col items-center justify-center gap-3 rounded-r-xl border-y border-r border-black/15 shadow-lg transition-[left] duration-300 hover:left-0 focus-visible:left-0 focus:outline-none focus:ring-2 focus:ring-blue-400"
      >
        <img className="h-7 w-7 object-contain" alt="" src={logo} />
        <span className="h-px w-6 bg-black/20" />
        {isOpen ? <HiOutlineX className="h-5 w-5 text-gray-900" /> : <HiMenuAlt3 className="h-5 w-5 text-gray-900" />}
      </button>

      <header className="fixed inset-x-0 top-0 z-50 flex h-16 items-center justify-between border-b border-white/10 bg-slate-800 px-4 shadow-md sm:px-6">
        <Link to="/" onClick={() => setIsOpen(false)} className="flex h-full w-fit items-center gap-3 text-xl font-bold leading-none text-white">
          <img className="h-10 w-10 shrink-0 object-contain" alt="Smart Rate logo" src={logo} />
          <span className="whitespace-nowrap">Smart Rate</span>
        </Link>
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open navigation menu"
          className="flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm font-semibold text-white transition-colors hover:border-white/35 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-amber-300"
        >
          <HiMenuAlt3 className="h-5 w-5" />
          <span>Menu</span>
        </button>
      </header>

      <button
        type="button"
        aria-label="Close navigation menu"
        onClick={() => setIsOpen(false)}
        className={`fixed inset-0 z-[60] bg-black/50 transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
      />

      <aside
        aria-hidden={!isOpen}
        style={{ backgroundColor: navbarColor }}
        className={`fixed left-0 top-1/2 z-[70] flex h-[90vh] max-h-[96vh] w-72 max-w-[85vw] -translate-y-1/2 flex-col rounded-r-xl shadow-2xl transition-transform duration-300 ease-in-out ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="flex items-center justify-center border-b border-black/10 px-5 py-4">
          <img className="h-10 w-10 object-contain" alt="Smart Rate logo" src={logo} />
        </div>
        <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-widest text-gray-700/80">Menu</p>
          {links.map(([label, to, shortcut]) => (
            <Link key={to} to={to} onClick={() => setIsOpen(false)} tabIndex={isOpen ? 0 : -1} className="mb-1 block rounded-lg px-3 py-2.5 font-semibold text-gray-900 transition-colors hover:bg-black/10 focus:bg-black/10 focus:outline-none">
              <span className="flex items-center justify-between gap-3">
                <span>{label}</span>
                {shortcut && <span className="text-xs font-medium text-gray-700/70">(Ctrl+{shortcut})</span>}
              </span>
            </Link>
          ))}
        </nav>
        <div className="relative border-t border-black/10 p-4">
          <div className="mb-3">
            {updateStatus === 'downloaded' ? (
              <button onClick={() => electronIpc?.send('install-update')} className="w-full rounded-md bg-green-700 px-3 py-2 text-sm font-semibold text-white hover:bg-green-800">Restart to install update</button>
            ) : (
              <button onClick={checkForUpdates} disabled={['checking', 'available', 'downloading'].includes(updateStatus)} className="w-full rounded-md bg-black/10 px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-black/15 disabled:opacity-60">
                {updateStatus === 'checking' ? 'Checking…' : updateStatus === 'available' ? 'Update found, preparing…' : updateStatus === 'downloading' ? `Downloading update… ${updatePercent}%` : 'Check for updates'}
              </button>
            )}
            {['current', 'dev', 'unavailable', 'error'].includes(updateStatus) && <p role="status" className="mt-2 text-xs text-gray-700">{updateStatus === 'current' ? 'You’re up to date.' : updateStatus === 'dev' ? 'Updates are available in the installed app.' : updateStatus === 'unavailable' ? 'Update check is unavailable.' : 'Could not check for updates. Check your internet connection and try again.'}</p>}
            {updateStatus === 'downloaded' && <p role="status" className="mt-2 text-xs text-gray-700">Update downloaded and ready to install.</p>}
          </div>
          <div className="flex items-center justify-between">
            <button onClick={() => setShowColorPicker((show) => !show)} className="rounded-md px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-black/10">Navbar color</button>
            <button onClick={() => window.close()} className="rounded-md px-3 py-2 text-sm font-semibold text-gray-900 hover:bg-black/10">Close app</button>
          </div>
          {showColorPicker && <div className="absolute bottom-full left-3 z-[90] mb-2"><Suspense fallback={<div className="h-24 w-56 rounded-lg bg-white/80" />}><SketchPicker color={navbarColor} onChangeComplete={(color) => setNavbarColor(color.hex)} /></Suspense></div>}
        </div>
      </aside>
    </>
  );
};

export default Navbar;

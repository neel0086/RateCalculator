import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  deleteBoxLayoutProject,
  exportBoxLayoutBackup,
  importBoxLayoutBackup,
  readBoxLayoutStore,
} from '../utils/boxLayoutStorage';

const buttonClass = 'rounded-md px-4 py-2 text-sm font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400';

const downloadJson = (name, data) => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const getDimensions = (project) => {
  const data = project.data || {};
  const unit = data.dimensionUnit || 'mm';
  return `${data.L || 0} x ${data.W || 0} x ${data.H || 0} ${unit}`;
};

const BoxLayoutData = () => {
  const navigate = useNavigate();
  const fileInput = useRef(null);
  const [projects, setProjects] = useState(() => readBoxLayoutStore().projects);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');

  const visibleProjects = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return projects;
    return projects.filter((project) => `${project.name} ${project.updated} ${getDimensions(project)}`.toLowerCase().includes(query));
  }, [projects, search]);

  const openProject = (project) => navigate('/box_layout_designer', { state: { boxLayoutProject: project } });

  const removeProject = (project) => {
    if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) return;
    setProjects(deleteBoxLayoutProject(project.id));
    setStatus(`Deleted ${project.name}.`);
  };

  const backup = () => {
    downloadJson(`box-layout-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBoxLayoutBackup());
    setStatus('Backup downloaded. Keep a copy somewhere safe.');
  };

  const importBackup = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const imported = importBoxLayoutBackup(JSON.parse(await file.text()));
      setProjects(imported);
      setStatus('Backup projects imported.');
    } catch (error) {
      setStatus(error.message || 'Could not import this backup file.');
    } finally {
      event.target.value = '';
    }
  };

  return (
    <main className="h-[calc(100vh-4rem)] overflow-y-auto px-4 pb-24 pt-20 text-left text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><h1 className="text-2xl font-bold text-amber-300">Box Layout Data</h1><p className="mt-1 text-sm text-gray-300">Manage saved box layouts and portable backups.</p></div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={backup} className={`${buttonClass} bg-blue-600 text-white hover:bg-blue-700`}>Backup now</button>
            <button type="button" onClick={() => fileInput.current?.click()} className={`${buttonClass} bg-slate-600 text-white hover:bg-slate-500`}>Import backup</button>
            <input ref={fileInput} type="file" accept="application/json,.json" onChange={importBackup} className="hidden" />
            <button type="button" onClick={() => navigate('/box_layout_designer')} className={`${buttonClass} bg-amber-500 text-gray-950 hover:bg-amber-400`}>New layout</button>
          </div>
        </div>

        {status && <p role="status" className="mb-3 rounded-lg border border-white/10 bg-slate-700 px-4 py-2 text-sm text-gray-200">{status}</p>}

        <section className="overflow-hidden rounded-xl border border-white/10 bg-slate-700/80 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
            <div><h2 className="text-lg font-semibold text-amber-200">Saved projects</h2><p className="mt-1 text-sm text-gray-300">{projects.length} project{projects.length === 1 ? '' : 's'} saved on this computer.</p></div>
            <input aria-label="Search box layout projects" value={search} onChange={(event) => setSearch(event.target.value)} className="smart-rate-input w-full max-w-sm rounded-md border px-3 py-2 text-sm text-gray-900 focus:outline-none" placeholder="Search layouts..." />
          </div>

          {visibleProjects.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm text-gray-200">
                <thead className="bg-slate-800 text-xs uppercase tracking-wide text-gray-300"><tr><th scope="col" className="px-4 py-3">Project</th><th scope="col" className="px-4 py-3">Box dimensions</th><th scope="col" className="px-4 py-3">Updated</th><th scope="col" className="px-4 py-3">Actions</th></tr></thead>
                <tbody>
                  {visibleProjects.map((project) => (
                    <tr key={project.id} className="border-b border-white/10 last:border-0 hover:bg-white/5">
                      <td className="px-4 py-3 font-semibold text-white">{project.name}</td>
                      <td className="px-4 py-3">{getDimensions(project)}</td>
                      <td className="px-4 py-3">{project.updated ? new Date(project.updated).toLocaleString() : '—'}</td>
                      <td className="px-4 py-3"><div className="flex gap-2"><button type="button" onClick={() => openProject(project)} className={`${buttonClass} bg-blue-600 px-3 py-1.5 text-white hover:bg-blue-700`}>Open</button><button type="button" onClick={() => downloadJson(`${project.name.replace(/[^a-z0-9-_]+/gi, '-') || 'box-layout'}.json`, project)} className={`${buttonClass} bg-slate-600 px-3 py-1.5 text-white hover:bg-slate-500`}>Export</button><button type="button" onClick={() => removeProject(project)} className={`${buttonClass} bg-red-700 px-3 py-1.5 text-white hover:bg-red-800`}>Delete</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-10 text-center"><p className="font-semibold text-gray-100">{projects.length ? 'No projects match your search.' : 'No saved box layout projects yet.'}</p><p className="mt-2 text-sm text-gray-300">Create a layout, then use Save project to keep a reusable copy here.</p></div>
          )}
        </section>

        <p className="mt-4 text-xs text-gray-400">Draft changes save automatically in this app's local storage. Use Backup now to download a portable copy of saved projects.</p>
      </div>
    </main>
  );
};

export default BoxLayoutData;

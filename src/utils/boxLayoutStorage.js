const STORAGE_KEY = 'smart-rate-box-layout-v1';

const emptyStore = () => ({ draft: null, projects: [], backups: [] });

export const readBoxLayoutStore = () => {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      draft: value.draft || null,
      projects: Array.isArray(value.projects) ? value.projects : [],
      backups: Array.isArray(value.backups) ? value.backups : [],
    };
  } catch (error) {
    return emptyStore();
  }
};

const writeStore = (store) => localStorage.setItem(STORAGE_KEY, JSON.stringify(store));

const createRollingBackup = (store) => {
  store.backups = [{
    created: new Date().toISOString(),
    draft: store.draft,
    projects: store.projects,
  }, ...store.backups].slice(0, 20);
};

export const saveBoxLayoutDraft = (draft) => {
  const store = readBoxLayoutStore();
  store.draft = draft;
  const latest = store.backups[0]?.created;
  if (!latest || Date.now() - new Date(latest).getTime() >= 10 * 60 * 1000) createRollingBackup(store);
  writeStore(store);
};

export const saveBoxLayoutProject = (name, data) => {
  const store = readBoxLayoutStore();
  const now = new Date().toISOString();
  store.projects.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim(),
    created: now,
    updated: now,
    data,
  });
  createRollingBackup(store);
  writeStore(store);
  return store.projects;
};

export const deleteBoxLayoutProject = (id) => {
  const store = readBoxLayoutStore();
  store.projects = store.projects.filter((project) => project.id !== id);
  createRollingBackup(store);
  writeStore(store);
  return store.projects;
};

export const importBoxLayoutBackup = (data) => {
  const incoming = Array.isArray(data)
    ? data
    : Array.isArray(data?.projects)
      ? data.projects
      : data?.name && data?.data
        ? [data]
        : null;
  if (!Array.isArray(incoming)) throw new Error('This file does not contain a box layout backup.');

  const store = readBoxLayoutStore();
  const projects = incoming.filter((project) => project && project.name && project.data);
  store.projects = [
    ...projects.map((project) => ({
      ...project,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      updated: project.updated || new Date().toISOString(),
    })),
    ...store.projects,
  ];
  if (!Array.isArray(data) && data.draft) store.draft = data.draft;
  createRollingBackup(store);
  writeStore(store);
  return store.projects;
};

export const exportBoxLayoutBackup = () => {
  const store = readBoxLayoutStore();
  createRollingBackup(store);
  writeStore(store);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    draft: store.draft,
    projects: store.projects,
  };
};

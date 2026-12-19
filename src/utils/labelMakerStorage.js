const STORAGE_KEY = 'smart-rate-label-maker-v1';

const emptyStore = () => ({ draft: null, projects: [], backups: [] });

export const readLabelMakerStore = () => {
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

const writeLabelMakerStore = (store) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
};

const createRollingBackup = (store) => {
  store.backups = [{
    created: new Date().toISOString(),
    draft: store.draft,
    projects: store.projects,
  }, ...store.backups].slice(0, 20);
};

export const saveLabelMakerDraft = (draft) => {
  const store = readLabelMakerStore();
  store.draft = draft;
  const latest = store.backups[0]?.created;
  if (!latest || Date.now() - new Date(latest).getTime() >= 10 * 60 * 1000) createRollingBackup(store);
  writeLabelMakerStore(store);
};

export const saveLabelMakerProject = (name, data) => {
  const store = readLabelMakerStore();
  const now = new Date().toISOString();
  store.projects.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: name.trim(),
    created: now,
    updated: now,
    data,
  });
  createRollingBackup(store);
  writeLabelMakerStore(store);
  return store.projects;
};

export const deleteLabelMakerProject = (id) => {
  const store = readLabelMakerStore();
  store.projects = store.projects.filter((project) => project.id !== id);
  createRollingBackup(store);
  writeLabelMakerStore(store);
  return store.projects;
};

export const importLabelMakerBackup = (data) => {
  const incoming = Array.isArray(data)
    ? data
    : Array.isArray(data?.projects)
      ? data.projects
      : data?.name && data?.data
        ? [data]
        : null;
  if (!Array.isArray(incoming)) throw new Error('This file does not contain a label project backup.');

  const store = readLabelMakerStore();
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
  writeLabelMakerStore(store);
  return store.projects;
};

export const exportLabelMakerBackup = () => {
  const store = readLabelMakerStore();
  createRollingBackup(store);
  writeLabelMakerStore(store);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    draft: store.draft,
    projects: store.projects,
  };
};

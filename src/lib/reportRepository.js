const STORAGE_KEY = 'issue-report.saved-reports';

function readReports() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch { return []; }
}

export function saveReport(report) {
  const saved = { ...report, id: `report-${Date.now()}`, savedAt: new Date().toISOString() };
  localStorage.setItem(STORAGE_KEY, JSON.stringify([saved, ...readReports()].slice(0, 50)));
  return saved;
}

export function getReport(id) {
  return readReports().find((report) => report.id === id) || null;
}

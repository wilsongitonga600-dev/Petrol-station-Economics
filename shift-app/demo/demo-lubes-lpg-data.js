// Demo-mode Lubes & LPG adapter. The page's product catalogue,
// calculations, reports and layout remain the same as the main application.
async function saveLubesLpgToServer(record, editingId) {
  const payload = {
    sale_date: record.date,
    lubes: record.lubes,
    lpg: record.lpg,
    lubes_total: record.lubesTotal,
    lpg_total: record.lpgTotal,
    grand_total: record.grandTotal,
    is_checkpoint: !!record.isCheckpoint,
  };
  return demoRequest(editingId ? '/lubes-lpg/' + encodeURIComponent(editingId) : '/lubes-lpg', {
    method: editingId ? 'PATCH' : 'POST',
    body: JSON.stringify(payload),
  });
}

async function loadMyLubesLpg(limit = 200) {
  return demoRequest('/lubes-lpg?limit=' + encodeURIComponent(Math.min(200, limit)));
}

async function loadMyLubesLpgInRange(fromDate, toDate) {
  return demoRequest('/lubes-lpg?from=' + encodeURIComponent(fromDate) + '&to=' + encodeURIComponent(toDate));
}

async function loadLubesLpgForDate(dateStr) {
  return demoRequest('/lubes-lpg?date=' + encodeURIComponent(dateStr));
}

async function deleteLubesLpgFromServer(id) {
  return demoRequest('/lubes-lpg/' + encodeURIComponent(id), { method: 'DELETE' });
}

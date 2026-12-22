// Demo-mode data adapter. It intentionally mirrors the production data
// helper's function signatures so the existing calculation/UI code is reused.
async function saveShiftToServer(record, editingId) {
  const payload = {
    shift_date: record.date,
    shift_name: record.shiftName,
    fuels: record.fuels,
    money: record.money,
    total_fuel_sales: record.totalFuelSales,
    total_money: record.totalMoney,
    variance: record.variance,
    is_checkpoint: !!record.isCheckpoint,
  };
  return demoRequest(editingId ? '/shifts/' + encodeURIComponent(editingId) : '/shifts', {
    method: editingId ? 'PATCH' : 'POST',
    body: JSON.stringify(payload),
  });
}

async function loadMyShifts(limit = 200) {
  return demoRequest('/shifts?limit=' + encodeURIComponent(Math.min(200, limit)));
}

async function loadMyShiftsInRange(fromDate, toDate) {
  const result = await loadMyShifts(200);
  if (result.error) return result;
  return {
    data: (result.data || []).filter((row) =>
      row.shift_date >= fromDate && row.shift_date <= toDate && !row.is_checkpoint
    ),
    error: null,
  };
}

async function deleteShiftFromServer(id) {
  return demoRequest('/shifts/' + encodeURIComponent(id), { method: 'DELETE' });
}

async function logActivity() {
  // Activity logs are deliberately not collected in the public demo.
}

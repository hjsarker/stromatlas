// Rows are sorted by interval start. Never attach older flows to a newer timestamp.
export function screenBorders(rows) {
  let baseline = null
  let previousTime = null
  return rows.map((row) => {
    if (previousTime === null || row.t - previousTime !== 900000) baseline = null
    previousTime = row.t
    if (!row.b) {
      // Keep comparing a run of flagged rows to the last usable quarter.
      if (!row.borderPending) baseline = null
      return row
    }
    if (baseline) {
      const drops = row.b.filter((mw, i) => mw === 0 && Math.abs(baseline[i]) >= 100)
      if (drops.length >= 3) return { ...row, b: null, borderPending: true }
    }
    baseline = row.b
    return row
  })
}

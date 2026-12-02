function toDateOnly(value) {
  if (typeof value !== "string") {
    return null;
  }

  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return null;
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
    ? null
    : date;
}

export default function matchesDateRange(value, fromDate, toDate) {
  if (!fromDate && !toDate) {
    return true;
  }

  const date = toDateOnly(value);
  if (!date || (fromDate && toDate && fromDate > toDate)) {
    return false;
  }

  return (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
}

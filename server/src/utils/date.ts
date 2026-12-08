const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function getStartOfTodayIST(): Date {
  const nowIst = new Date(Date.now() + IST_OFFSET_MS);
  const startOfDayIstUtc = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate()
  );
  return new Date(startOfDayIstUtc - IST_OFFSET_MS);
}

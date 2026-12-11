import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

export const HOSPITAL_TIMEZONE = 'Asia/Kolkata';

/**
 * Return tomorrow's calendar date in IST (Asia/Kolkata) formatted as YYYY-MM-DD.
 */
export function getTomorrowIst() {
  return dayjs().tz(HOSPITAL_TIMEZONE).add(1, 'day').format('YYYY-MM-DD');
}

/**
 * Return true only if the appointment start time in IST (Asia/Kolkata)
 * is strictly more than 120 minutes after the current IST time.
 */
export function canCancelAppointment(date, timeSlot) {
  if (!date || !timeSlot) {
    return false;
  }

  const startIst = dayjs.tz(
    `${date} ${timeSlot}`,
    'YYYY-MM-DD HH:mm',
    HOSPITAL_TIMEZONE
  );
  if (!startIst.isValid()) {
    return false;
  }

  const nowIst = dayjs().tz(HOSPITAL_TIMEZONE);
  return startIst.diff(nowIst, 'minute', true) > 120;
}

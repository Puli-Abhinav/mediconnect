const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
const customParseFormat = require('dayjs/plugin/customParseFormat');

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);

const HOSPITAL_TIMEZONE = 'Asia/Kolkata';
const SLOT_START_MINUTES = 10 * 60; // 10:00
const SLOT_END_MINUTES = 16 * 60 + 30; // 16:30
const SLOT_STEP_MINUTES = 30;

function generateDailySlots(startMinutes, endMinutes, stepMinutes) {
  const slots = [];
  for (let mins = startMinutes; mins <= endMinutes; mins += stepMinutes) {
    const hours = String(Math.floor(mins / 60)).padStart(2, '0');
    const minutes = String(mins % 60).padStart(2, '0');
    slots.push(`${hours}:${minutes}`);
  }
  return Object.freeze(slots);
}

const DAILY_SLOTS = generateDailySlots(
  SLOT_START_MINUTES,
  SLOT_END_MINUTES,
  SLOT_STEP_MINUTES
);
const SLOT_SET = new Set(DAILY_SLOTS);

/**
 * Check whether a slot string matches one of the 14 fixed daily "HH:mm" slots.
 */
function isValidSlot(slot) {
  return typeof slot === 'string' && SLOT_SET.has(slot);
}

/**
 * Validate a strict YYYY-MM-DD real calendar date independent of server timezone.
 */
function isValidCalendarDate(dateStr) {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }
  return dayjs.utc(dateStr, 'YYYY-MM-DD', true).isValid();
}

/**
 * Return true if the slot start time on dateStr in IST (Asia/Kolkata)
 * is at or before the given "now" instant.
 *
 * @param {string} dateStr - YYYY-MM-DD
 * @param {string} slot - HH:mm
 * @param {Date | string | number | import('dayjs').Dayjs} [now=new Date()]
 */
function isSlotInPast(dateStr, slot, now = new Date()) {
  if (!isValidCalendarDate(dateStr) || !isValidSlot(slot)) {
    throw new Error('Invalid date or slot');
  }

  const slotStartIst = dayjs.tz(
    `${dateStr} ${slot}`,
    'YYYY-MM-DD HH:mm',
    HOSPITAL_TIMEZONE
  );
  const nowIst = dayjs(now).tz(HOSPITAL_TIMEZONE);

  return !slotStartIst.isAfter(nowIst);
}

module.exports = {
  HOSPITAL_TIMEZONE,
  SLOT_START_MINUTES,
  SLOT_END_MINUTES,
  SLOT_STEP_MINUTES,
  DAILY_SLOTS,
  isValidSlot,
  isValidCalendarDate,
  isSlotInPast,
};

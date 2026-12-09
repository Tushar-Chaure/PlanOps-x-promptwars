/**
 * Escape text values per RFC 5545 (backslash, semicolon, comma, newline).
 * @param {unknown} value
 * @returns {string}
 */
function escapeIcsText(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Format YYYY-MM-DD and HH:MM into floating local ICS timestamp YYYYMMDDTHHMMSS.
 * @param {string} dateStr
 * @param {string} timeStr
 * @returns {string}
 */
function toFloatingDateTime(dateStr, timeStr) {
  const cleanDate = String(dateStr || '').replace(/-/g, '');
  const parts = String(timeStr || '00:00').trim().split(':');
  const hh = String(parts[0] || '00').padStart(2, '0');
  const mm = String(parts[1] || '00').padStart(2, '0');
  return `${cleanDate}T${hh}${mm}00`;
}

/**
 * Format YYYY-MM-DD into YYYYMMDD and compute next day for all-day DTEND.
 * @param {string} dateStr
 * @returns {{ start: string, end: string }}
 */
function toAllDayRange(dateStr) {
  const [y, m, d] = String(dateStr || '2026-01-01').split('-').map(Number);
  const startDt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const endDt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  const fmt = (dt) => dt.toISOString().slice(0, 10).replace(/-/g, '');
  return { start: fmt(startDt), end: fmt(endDt) };
}

/**
 * Format current UTC time as YYYYMMDDTHHMMSSZ for DTSTAMP.
 * @returns {string}
 */
function utcStamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Generate an RFC 5545 VCALENDAR (.ics) string for a PlanOps plan.
 * Includes timed floating-local VEVENTs for schedule items and all-day VEVENTs
 * with 1-day-before VALARM reminders for checklist tasks.
 *
 * @param {import('../../server/schema.js').Plan} plan
 * @param {import('../../server/schema.js').EventRequest} request
 * @returns {string}
 */
export function generatePlanIcs(plan, request) {
  const eventName = request?.event_type || 'Event';
  const calName = escapeIcsText(`PlanOps - ${eventName}`);
  const location = request?.location ? escapeIcsText(request.location) : '';
  const stamp = utcStamp();

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PlanOps//Smart Event Planning//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${calName}`,
    `NAME:${calName}`,
  ];

  const schedule = Array.isArray(plan?.schedule) ? plan.schedule : [];
  schedule.forEach((item, idx) => {
    if (!item?.date || !item?.start || !item?.end) return;
    const uid = `planops-schedule-${item.id || idx}-${stamp}@planops.local`;
    const descParts = [
      `Activity: ${item.activity_id || item.id || 'N/A'}`,
      `Track: ${item.track || 'main'}`,
      `Owner: ${item.owner_role || 'Team'}`,
    ];
    if (item.notes) descParts.push(`Notes: ${item.notes}`);

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toFloatingDateTime(item.date, item.start)}`,
      `DTEND:${toFloatingDateTime(item.date, item.end)}`,
      `SUMMARY:${escapeIcsText(item.title || 'Scheduled Activity')}`,
      `DESCRIPTION:${escapeIcsText(descParts.join(' | '))}`
    );
    if (location) {
      lines.push(`LOCATION:${location}`);
    }
    lines.push('END:VEVENT');
  });

  const checklist = Array.isArray(plan?.checklist) ? plan.checklist : [];
  checklist.forEach((task, idx) => {
    if (!task?.due_date || !/^\d{4}-\d{2}-\d{2}$/.test(task.due_date)) return;
    const { start, end } = toAllDayRange(task.due_date);
    const uid = `planops-task-${task.id || idx}-${stamp}@planops.local`;
    const desc = [
      `Category: ${task.category || 'General'}`,
      `Owner: ${task.owner_role || 'Team'}`,
      `Priority: ${task.priority || 'medium'}`,
      task.linked_activity_id ? `Linked Activity: ${task.linked_activity_id}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeIcsText(`[Task] ${task.task || 'Checklist Item'}`)}`,
      `DESCRIPTION:${escapeIcsText(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Reminder: ${task.task || 'Task'} is due tomorrow`)}`,
      'TRIGGER:-P1D',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

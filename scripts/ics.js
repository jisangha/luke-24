'use strict';
// 읽기 알림용 캘린더 파일(.ics). 12월 1~24일, 하루 하나씩 정한 시각에 알림이 울리는 일정을 만든다.
// 정적 호스팅에서도 아무 시각이나 고를 수 있게 하루 전체를 5분 단위로 만든다 (288개, 1.5MB 정도).

const YEAR = 2026;
const DAYS = 24;
const STEP = 5;
const TIMES = [];
for (let m = 0; m < 24 * 60; m += STEP) {
  TIMES.push(`${String(Math.floor(m / 60)).padStart(2, '0')}${String(m % 60).padStart(2, '0')}`);
}

// RFC 5545: 한 줄은 75바이트까지, 넘으면 CRLF + 공백으로 접는다 (UTF-8 글자는 쪼개지 않음)
function fold(line) {
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

function makeIcs(hhmm, siteUrl) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//luke24//ko',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:누가복음 24일',
    'X-WR-TIMEZONE:Asia/Seoul',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Seoul',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:KST',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];
  for (let d = 1; d <= DAYS; d++) {
    const day = `${YEAR}12${String(d).padStart(2, '0')}`;
    lines.push(
      'BEGIN:VEVENT',
      `UID:luke24-${YEAR}-day${d}@luke24`,
      `DTSTAMP:${YEAR}1130T000000Z`,
      `DTSTART;TZID=Asia/Seoul:${day}T${hhmm}00`,
      'DURATION:PT15M',
      `SUMMARY:${esc(`누가복음 ${d}장 읽기`)}`,
      `DESCRIPTION:${esc(`오늘 읽을 곳은 누가복음 ${d}장이에요\n${siteUrl}`)}`,
      `URL:${siteUrl}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${esc(`누가복음 ${d}장 읽을 시간`)}`,
      'TRIGGER:PT0M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

module.exports = { makeIcs, TIMES };

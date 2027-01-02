import { WEEKDAYS, type OpeningHours } from '../types/Restaurant';

const DAY = 1440;
export const CLOSING_SOON_MINUTES = 30;

export type OpeningStatus =
  | { kind: 'unknown' }
  /** closesAt이 null이면 24시간 영업 */
  | { kind: 'open'; closesAt: string | null }
  | { kind: 'closingSoon'; minutesLeft: number; closesAt: string }
  | { kind: 'closed'; dayOff: boolean; opensAt: string | null };

interface Span {
  start: number;
  end: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

/** 절대 시각을 해당 시간대의 벽시계 날짜(일 번호)와 분으로 바꾼다. */
function wallClock(now: Date, timezone?: string): { day: number; minutes: number } {
  const key = timezone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    });
    // 시간대를 생략한 경우는 사용 중 시스템 시간대가 바뀔 수 있어 캐시하지 않는다.
    if (timezone) formatters.set(key, formatter);
  }
  const part = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, Number(p.value)]));
  return {
    day: Date.UTC(part.year, part.month - 1, part.day) / 86_400_000,
    minutes: part.hour * 60 + part.minute + part.second / 60,
  };
}

const parseTime = (text: string) => {
  const [hour, minute] = text.split(':').map(Number);
  return hour * 60 + minute;
};

const formatTime = (minutes: number) => {
  const m = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

/** 하루치 영업 구간. offset은 오늘 기준 날짜 차이. 정보가 없으면 null. */
function spansOf(hours: OpeningHours, today: number, offset: number): Span[] | null {
  const day = today + offset;
  const isoDate = new Date(day * 86_400_000).toISOString().slice(0, 10);
  if (hours.closedDates?.includes(isoDate)) return [];
  // 1970-01-01(일 번호 0)은 목요일이다.
  const ranges = hours.weekly[WEEKDAYS[(day + 4) % 7]];
  if (!ranges) return null;
  return ranges.map(({ open, close }) => {
    const start = parseTime(open);
    const end = parseTime(close);
    return { start: start + offset * DAY, end: (end <= start ? end + DAY : end) + offset * DAY };
  });
}

export function getOpeningStatus(hours: OpeningHours | null, now: Date): OpeningStatus {
  if (!hours) return { kind: 'unknown' };
  const { day, minutes } = wallClock(now, hours.timezone);
  const yesterday = spansOf(hours, day, -1);
  const today = spansOf(hours, day, 0);
  const contains = (span: Span) => span.start <= minutes && minutes < span.end;
  const current = [...(yesterday ?? []), ...(today ?? [])].find(contains);

  if (current) {
    // 다음 구간이 바로 이어지면(예: 24시간 영업) 진짜 마감 시각까지 연장한다.
    const upcoming = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((offset) => spansOf(hours, day, offset) ?? []);
    let end = current.end;
    for (let next; (next = upcoming.find((s) => s.start <= end && end < s.end)); ) end = next.end;
    const left = end - minutes;
    if (left >= 6 * DAY) return { kind: 'open', closesAt: null };
    const closesAt = formatTime(end);
    return left < CLOSING_SOON_MINUTES
      ? { kind: 'closingSoon', minutesLeft: Math.max(1, Math.floor(left)), closesAt }
      : { kind: 'open', closesAt };
  }

  if (!today) return { kind: 'unknown' };
  const nextStart = today.map((s) => s.start).filter((s) => s > minutes).sort((a, b) => a - b)[0];
  // 어제 정보가 없으면 새벽 연장 영업 중일 수도 있으므로 첫 개점 전까지는 단정하지 않는다.
  if (!yesterday && !today.some((s) => s.start <= minutes)) return { kind: 'unknown' };
  return {
    kind: 'closed',
    dayOff: today.length === 0,
    opensAt: nextStart === undefined ? null : formatTime(nextStart),
  };
}

export function describeOpeningStatus(status: OpeningStatus): { label: string; detail: string } {
  switch (status.kind) {
    case 'unknown':
      return { label: '', detail: '' }; // 모르면 아무 말도 하지 않는다
    case 'open':
      return { label: '영업 중', detail: status.closesAt ? `${status.closesAt}까지` : '24시간' };
    case 'closingSoon':
      return { label: `${status.minutesLeft}분 뒤 영업 종료`, detail: `${status.closesAt}까지` };
    case 'closed':
      if (status.dayOff) return { label: '오늘 휴무', detail: '' };
      return { label: '영업 중 아님', detail: status.opensAt ? `${status.opensAt} 시작` : '' };
  }
}

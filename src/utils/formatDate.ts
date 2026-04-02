import dayjs from 'dayjs';

export function formatDate(date: string): string {
  return dayjs(date).format('DD MMM YYYY');
}

export function formatDateTime(date: string): string {
  return dayjs(date).format('DD MMM YYYY, h:mm A');
}

export function todayISO(): string {
  return dayjs().format('YYYY-MM-DD');
}

export function tomorrowISO(): string {
  return dayjs().add(1, 'day').format('YYYY-MM-DD');
}

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export const today = () => new Date().toISOString().slice(0, 10);

export function addDays(day, count) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

// Âge en mois révolus à une date donnée.
export function ageInMonths(birthDate, day) {
  const [birthYear, birthMonth, birthDay] = birthDate.split('-').map(Number);
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const months = (year - birthYear) * 12 + (month - birthMonth);
  return dayOfMonth < birthDay ? months - 1 : months;
}

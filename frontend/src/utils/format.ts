import type { Lang } from '../i18n'
export function money(value: number | string, lang: Lang = 'en') { return new Intl.NumberFormat(lang === 'fa' ? 'fa-IR' : 'en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(Number(value)) }
export function dateTime(value: string, lang: Lang = 'en') { return new Intl.DateTimeFormat(lang === 'fa' ? 'fa-IR' : 'en-GB', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(value)) }
export function number(value: number, lang: Lang = 'en') { return new Intl.NumberFormat(lang === 'fa' ? 'fa-IR' : 'en-US').format(value) }

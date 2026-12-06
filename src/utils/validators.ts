const DNS_SUBDOMAIN = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
const DNS_LABEL = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;
const LABEL_NAME = /^([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9]$/;
const LABEL_VALUE = /^(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?$/;
const QUANTITY = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+|Ki|Mi|Gi|Ti|Pi|Ei|n|u|m|k|M|G|T|P|E)?$/;

export type ValidationResult = boolean | string;

const CRON_MACROS = ['@yearly', '@annually', '@monthly', '@weekly', '@daily', '@midnight', '@hourly'];
const CRON_FIELD = /^(\*|\?|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?(,(\*|[0-9A-Za-z]+(-[0-9A-Za-z]+)?)(\/\d+)?)*$/;

export class Validators {
  /** RFC 1123 subdomain (metadata.name for most resources). Empty is an error. */
  static dnsName(val: string): ValidationResult {
    if (!val) return 'Value is required';
    if (val.length > 253) return 'Must be at most 253 characters';
    if (!DNS_SUBDOMAIN.test(val)) return 'Must be lowercase letters, digits, "-" or ".", starting and ending with a letter or digit';
    return true;
  }

  /** RFC 1123 label (namespaces, container names). Empty is an error. */
  static dnsLabel(val: string): ValidationResult {
    if (!val) return 'Value is required';
    if (val.length > 63) return 'Must be at most 63 characters';
    if (!DNS_LABEL.test(val)) return 'Must be lowercase letters, digits or "-", starting and ending with a letter or digit';
    return true;
  }

  static port(val: number | undefined): ValidationResult {
    if (val === undefined) return true;
    if (!Number.isInteger(val) || val < 1 || val > 65535) return 'Port must be an integer between 1 and 65535';
    return true;
  }

  static integer(val: unknown): ValidationResult {
    if (val === undefined || val === '') return true;
    if (!Number.isInteger(Number(val))) return 'Must be a valid integer';
    return true;
  }

  /** Label/annotation key, with an optional DNS-subdomain prefix: "app.kubernetes.io/name". */
  static labelKey(key: string): ValidationResult {
    const parts = key.split('/');
    if (parts.length > 2) return `Invalid key "${key}": at most one "/" allowed`;
    const name = parts.length === 2 ? parts[1]! : parts[0]!;
    if (parts.length === 2) {
      const prefix = parts[0]!;
      if (prefix.length > 253 || !DNS_SUBDOMAIN.test(prefix)) return `Invalid key prefix "${prefix}"`;
    }
    if (!name || name.length > 63 || !LABEL_NAME.test(name)) {
      return `Invalid key "${key}": use letters, digits, "-", "_" or "." (max 63), starting and ending alphanumeric`;
    }
    return true;
  }

  static labelValue(val: string): ValidationResult {
    if (val.length > 63 || !LABEL_VALUE.test(val)) {
      return `Invalid label value "${val}": use letters, digits, "-", "_" or "." (max 63), starting and ending alphanumeric`;
    }
    return true;
  }

  /** Cron schedule as accepted by CronJobs: 5 fields ("0 3 * * *"), @-macros, optional TZ= prefix. */
  static cron(value: string): true | string {
    const v = value.trim();
    if (CRON_MACROS.includes(v) || /^@every \S+$/.test(v)) return true;
    const parts = v.replace(/^(CRON_)?TZ=\S+\s+/, '').split(/\s+/);
    if (parts.length !== 5 || !parts.every((p) => CRON_FIELD.test(p))) {
      return 'Use cron format "minute hour day-of-month month day-of-week", e.g. "0 3 * * *" (03:00 daily) or @hourly';
    }
    return true;
  }

  /** Resource quantity such as 500m, 1, 1.5, 128Mi, 10Gi. */
  static quantity(val: string): ValidationResult {
    if (!QUANTITY.test(val)) return `Invalid quantity "${val}" (examples: 500m, 2, 128Mi, 10Gi)`;
    return true;
  }
}

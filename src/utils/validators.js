export class Validators {
    static dnsName(val) {
        const regex = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
        if (!val)
            return 'Value is required';
        if (val.length > 253)
            return 'Must be less than 253 characters';
        if (!regex.test(val))
            return 'Must be a valid DNS name (lowercase alphanumeric and hyphens)';
        return true;
    }
    static port(val) {
        if (val < 1 || val > 65535)
            return 'Port must be between 1 and 65535';
        return true;
    }
    static integer(val) {
        if (!Number.isInteger(Number(val)))
            return 'Must be a valid integer';
        return true;
    }
}
//# sourceMappingURL=validators.js.map
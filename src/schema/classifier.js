export var FieldTier;
(function (FieldTier) {
    FieldTier["Basic"] = "basic";
    FieldTier["Advanced"] = "advanced";
})(FieldTier || (FieldTier = {}));
const BASIC_FIELDS = [
    'name',
    'namespace',
    'image',
    'replicas',
    'port',
    'containerPort',
    'selector',
    'labels',
    'type'
];
export class FieldClassifier {
    static classify(fieldName, path) {
        // Top-level fields or common basic fields
        if (path.length <= 1) {
            if (BASIC_FIELDS.includes(fieldName)) {
                return FieldTier.Basic;
            }
            // metadata is usually basic if it's top level
            if (fieldName === 'metadata')
                return FieldTier.Basic;
            if (fieldName === 'spec')
                return FieldTier.Basic;
        }
        // Deeply nested fields are generally advanced unless explicitly in BASIC_FIELDS
        if (BASIC_FIELDS.includes(fieldName)) {
            return FieldTier.Basic;
        }
        return FieldTier.Advanced;
    }
}
//# sourceMappingURL=classifier.js.map
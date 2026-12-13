import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import indexSchema from '../../schema/index.schema.json';
import packSchema from '../../schema/pack.schema.json';

const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const packValidator = ajv.compile(packSchema);
const indexValidator = ajv.compile(indexSchema);

export function packSchemaError(pack: unknown): string | null {
  return packValidator(pack) ? null : `violates the pack schema: ${ajv.errorsText(packValidator.errors)}`;
}

export function indexSchemaError(index: unknown): string | null {
  return indexValidator(index) ? null : `violates the index schema: ${ajv.errorsText(indexValidator.errors)}`;
}

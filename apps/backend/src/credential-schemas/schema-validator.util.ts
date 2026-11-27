import { BadRequestException } from '@nestjs/common';
import { z, ZodTypeAny } from 'zod';
import type { SchemaFieldDefinition } from '@certichain/shared-types';

const ALLOWED_TYPES = new Set([
  'text',
  'number',
  'date',
  'email',
  'url',
  'boolean',
  'select',
  'multiselect',
  'textarea',
]);

export const fieldDefinitionZod = z.object({
  key: z.string().regex(/^[a-zA-Z0-9_]{1,50}$/, 'Field key must be alphanumeric/underscore'),
  label: z.string().min(1).max(100),
  type: z.enum([
    'text',
    'number',
    'date',
    'email',
    'url',
    'boolean',
    'select',
    'multiselect',
    'textarea',
  ]),
  required: z.boolean().default(false),
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  options: z.array(z.string()).optional(),
  minLength: z.number().int().min(0).optional(),
  maxLength: z.number().int().min(1).optional(),
});

export function validateSchemaFieldDefinitions(fields: unknown[]): SchemaFieldDefinition[] {
  const seenKeys = new Set<string>();
  const validated: SchemaFieldDefinition[] = [];

  for (const raw of fields) {
    const parsed = fieldDefinitionZod.safeParse(raw);
    if (!parsed.success) {
      throw new BadRequestException(
        `Invalid schema field definition: ${parsed.error.issues[0]?.message ?? 'unknown error'}`,
      );
    }
    const def = parsed.data;
    if (!ALLOWED_TYPES.has(def.type)) {
      throw new BadRequestException(`Unsupported field type: ${def.type}`);
    }
    if (seenKeys.has(def.key)) {
      throw new BadRequestException(`Duplicate schema field key: ${def.key}`);
    }
    if ((def.type === 'select' || def.type === 'multiselect') && (!def.options || def.options.length === 0)) {
      throw new BadRequestException(`Field "${def.key}" of type ${def.type} requires options`);
    }
    seenKeys.add(def.key);
    validated.push(def);
  }

  return validated;
}

export function validateCredentialPayloadAgainstSchema(
  fields: SchemaFieldDefinition[],
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const shape: Record<string, ZodTypeAny> = {};

  for (const field of fields) {
    let validator: ZodTypeAny;
    switch (field.type) {
      case 'number':
        validator = z.coerce.number();
        break;
      case 'boolean':
        validator = z.boolean();
        break;
      case 'email':
        validator = z.string().email();
        break;
      case 'url':
        validator = z.string().url();
        break;
      case 'date':
        validator = z.string().refine(v => !Number.isNaN(Date.parse(v)), 'Invalid date format');
        break;
      case 'select':
        validator = field.options?.length
          ? z.string().refine(v => field.options!.includes(v), `Must be one of: ${field.options!.join(', ')}`)
          : z.string();
        break;
      case 'multiselect':
        validator = field.options?.length
          ? z.array(z.string()).refine(
              arr => arr.every(v => field.options!.includes(v)),
              `All selections must be from: ${field.options!.join(', ')}`,
            )
          : z.array(z.string());
        break;
      default: {
        let str = z.string();
        if (field.minLength !== undefined) str = str.min(field.minLength);
        if (field.maxLength !== undefined) str = str.max(field.maxLength);
        validator = str;
        break;
      }
    }

    shape[field.key] = field.required ? validator : validator.optional();
  }

  const schema = z.object(shape);
  const result = schema.safeParse(payload);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new BadRequestException(
      `Credential custom field validation failed (${first?.path.join('.') || 'root'}): ${first?.message}`,
    );
  }

  return result.data;
}


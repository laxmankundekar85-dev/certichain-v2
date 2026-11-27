import { BadRequestException } from '@nestjs/common';
import {
  validateCredentialPayloadAgainstSchema,
  validateSchemaFieldDefinitions,
} from './schema-validator.util';

describe('schema-validator.util', () => {
  it('validates all 9 supported field types', () => {
    const fields = validateSchemaFieldDefinitions([
      { key: 'fullName', label: 'Full Name', type: 'text', required: true },
      { key: 'credits', label: 'Credits', type: 'number', required: true },
      { key: 'completedOn', label: 'Completed On', type: 'date', required: true },
      { key: 'contactEmail', label: 'Email', type: 'email', required: true },
      { key: 'portfolioUrl', label: 'Portfolio', type: 'url', required: false },
      { key: 'honors', label: 'Honors', type: 'boolean', required: false },
      { key: 'grade', label: 'Grade', type: 'select', required: true, options: ['A', 'B', 'C'] },
      {
        key: 'skills',
        label: 'Skills',
        type: 'multiselect',
        required: true,
        options: ['Solidity', 'TypeScript', 'NestJS'],
      },
      { key: 'notes', label: 'Notes', type: 'textarea', required: false },
    ]);

    expect(fields).toHaveLength(9);

    const validated = validateCredentialPayloadAgainstSchema(fields, {
      fullName: 'Aarav Sharma',
      credits: '120',
      completedOn: '2026-05-10',
      contactEmail: 'aarav@example.edu',
      portfolioUrl: 'https://example.edu/aarav',
      honors: true,
      grade: 'A',
      skills: ['Solidity', 'TypeScript'],
      notes: 'Graduated top of class',
    });

    expect(validated.credits).toBe(120);
    expect(validated.grade).toBe('A');
    expect(validated.skills).toEqual(['Solidity', 'TypeScript']);
  });

  it('rejects duplicate field keys and select fields without options', () => {
    expect(() =>
      validateSchemaFieldDefinitions([
        { key: 'dup', label: 'One', type: 'text', required: true },
        { key: 'dup', label: 'Two', type: 'text', required: false },
      ]),
    ).toThrow(BadRequestException);

    expect(() =>
      validateSchemaFieldDefinitions([
        { key: 'track', label: 'Track', type: 'select', required: true },
      ]),
    ).toThrow(BadRequestException);
  });

  it('rejects missing required fields and invalid select options in payload', () => {
    const fields = validateSchemaFieldDefinitions([
      { key: 'track', label: 'Track', type: 'select', required: true, options: ['AI', 'Blockchain'] },
    ]);

    expect(() => validateCredentialPayloadAgainstSchema(fields, {})).toThrow(BadRequestException);
    expect(() =>
      validateCredentialPayloadAgainstSchema(fields, { track: 'InvalidTrack' }),
    ).toThrow(BadRequestException);
  });
});


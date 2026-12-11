import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateId,
  validateStringInput,
  validatePath,
  parseNumber,
  ValidationError,
} from '../../../src/helpers/validate.ts';
import { SevallaApiError, formatIssue } from '../../../src/errors/api-error.ts';
import { SevallaCliError } from '../../../src/errors/cli-error.ts';

describe('validateId', () => {
  it('should accept a valid ID', () => {
    assert.equal(validateId('abc-123'), 'abc-123');
    assert.equal(validateId('my_app_42'), 'my_app_42');
  });

  it('should reject empty string', () => {
    assert.throws(() => validateId(''), ValidationError);
    assert.throws(() => validateId('   '), ValidationError);
  });

  it('should reject control characters', () => {
    assert.throws(() => validateId('abc\x00def'), ValidationError);
    assert.throws(() => validateId('abc\ndef'), ValidationError);
  });

  it('should reject path traversal', () => {
    assert.throws(() => validateId('../etc/passwd'), ValidationError);
    assert.throws(() => validateId('foo/../bar'), ValidationError);
  });

  it('should reject suspicious characters', () => {
    assert.throws(() => validateId('id?query'), ValidationError);
    assert.throws(() => validateId('id#frag'), ValidationError);
    assert.throws(() => validateId('id%20enc'), ValidationError);
    assert.throws(() => validateId('id with spaces'), ValidationError);
    assert.throws(() => validateId('path/seg'), ValidationError);
    assert.throws(() => validateId('back\\slash'), ValidationError);
  });

  it('should use custom label in error message', () => {
    assert.throws(
      () => validateId('', 'Application ID'),
      (err: Error) => err.message.includes('Application ID'),
    );
  });
});

describe('validateStringInput', () => {
  it('should accept normal strings', () => {
    assert.equal(validateStringInput('hello world'), 'hello world');
  });

  it('should reject control characters', () => {
    assert.throws(() => validateStringInput('abc\x00def'), ValidationError);
    assert.throws(() => validateStringInput('abc\x1fdef'), ValidationError);
  });

  it('should allow special URL-like characters', () => {
    assert.equal(validateStringInput('https://example.com?q=1'), 'https://example.com?q=1');
  });
});

describe('validatePath', () => {
  it('should accept normal paths', () => {
    assert.equal(validatePath('/applications/123'), '/applications/123');
  });

  it('should reject path traversal', () => {
    assert.throws(() => validatePath('/applications/../etc/passwd'), ValidationError);
  });
});

describe('parseNumber', () => {
  it('should parse numbers, including 0 and negatives', () => {
    assert.equal(parseNumber('0', '--weight'), 0);
    assert.equal(parseNumber('-12.5', '--longitude'), -12.5);
  });

  it('should reject empty and non-numeric values', () => {
    for (const value of ['', '  ', 'abc', 'NaN', 'Infinity', undefined]) {
      assert.throws(() => parseNumber(value, '--weight'), SevallaCliError);
    }
  });
});

describe('API validation issues', () => {
  it('should name the field of each issue', () => {
    assert.equal(
      formatIssue({ instancePath: '/failover/rules/0/window_s', message: 'Invalid input' }),
      'failover.rules.0.window_s: Invalid input',
    );
    assert.equal(formatIssue({ instancePath: '', message: 'Send at least one field' }), 'Send at least one field');
  });

  it('should include the issues in JSON output', () => {
    const error = new SevallaApiError(400, "Request doesn't match the schema", {
      issues: [{ instancePath: '/limit', message: 'Too big' }],
    });
    assert.deepEqual(error.toJSON(), {
      error: { status: 400, message: "Request doesn't match the schema", issues: ['limit: Too big'] },
    });
  });
});

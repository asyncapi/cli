import fs from 'fs';
import path from 'path';
import { expect, test } from '@oclif/test';

import TestHelper from '../helpers/index';
import { CONTEXT_FILE_PATH } from '../../src/domains/models/Context';

const testHelper = new TestHelper();

describe('config:context, positive scenario', () => {
  after(() => {
    testHelper.deleteDummyContextFile();
  });

  before(() => {
    testHelper.createDummyContextFile();
  });

  describe('config:context:current', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:current'])
      .it('should show current context', (ctx, done) => {
        expect(ctx.stdout).to.equals(
          `${testHelper.context.current}: ${testHelper.context.store['home']}\n`
        );
        expect(ctx.stderr).to.equals('');
        done();
      });

    test
      .stdout()
      .command(['config:context:current', '--json'])
      .it('returns structured current context data', (ctx) => {
        const output = JSON.parse(ctx.stdout);
        expect(output.status).to.equal('success');
        expect(output.data.context.name).to.equal(testHelper.context.current);
      });
  });

  describe('config:context:list', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:list'])
      .it(
        'should list contexts prints list if context file is present',
        (ctx, done) => {
          expect(ctx.stdout).to.equals(
            `home: ${path.resolve(
              __dirname,
              '../fixtures/specification.yml'
            )}\ncode: ${path.resolve(__dirname, '../fixtures/specification.yml')}\n`
          );
          expect(ctx.stderr).to.equals('');
          done();
        }
      );
  });

  describe('config:context:add', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'test', './test/integration/specification.yml'])
      .it('should add new context called "test"', (ctx, done) => {
        expect(ctx.stdout).to.equals(
          '🎉 Context test added successfully!\nYou can set it as your current context:\n  asyncapi config context use test\nYou can use this context when needed by passing test as a parameter:\n  asyncapi validate test\n'
        );
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:add', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'test', './test/specification.yml'])
      .it(
        'should NOT add new context with already existing in context file name "test"',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.equals(
            `ContextError: Context with name "test" already exists in context file "${CONTEXT_FILE_PATH}".\n`
          );
          done();
        }
      );
  });

  describe('config:context:edit', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:edit', 'test', './test/specification2.yml'])
      .it('should edit existing context "test"', (ctx, done) => {
        expect(ctx.stdout).to.contain('🎉 Context test edited successfully!');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:use', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:use', 'code'])
      .it('should update the current context', (ctx, done) => {
        expect(ctx.stdout).to.equals('Context code is now set as current.\n');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  // On direct execution of `chmodSync(CONTEXT_FILE_PATH, '444')` context file's
  // permissions get changed to 'read only' in file system, but `@oclif/test`'s
  // test still passes. Thus there is no sense in implementation of
  // `writeFile()` faulty scenario with `@oclif/test` framework.
  describe('config:context:remove', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:remove', 'code'])
      .it('should remove existing context', (ctx, done) => {
        expect(ctx.stdout).to.equals('Context code removed successfully!\n\n');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:init', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:init'])
      .it('should initialize new empty context file without a switch', (ctx, done) => {
        expect(ctx.stdout).to.contain('🎉 Context initialized at');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:init', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:init', '.'])
      .it('should initialize new empty context file with switch "."', (ctx, done) => {
        expect(ctx.stdout).to.contain('🎉 Context initialized at');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:init', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:init', './'])
      .it('should initialize new empty context file with switch "./"', (ctx, done) => {
        expect(ctx.stdout).to.contain('🎉 Context initialized at');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });

  describe('config:context:init', () => {
    test
      .stderr()
      .stdout()
      .command(['config:context:init', '~'])
      .it('should initialize new empty context file with switch "~"', (ctx, done) => {
        expect(ctx.stdout).to.contain('🎉 Context initialized at');
        expect(ctx.stderr).to.equals('');
        done();
      });
  });
});

describe('config:context, negative scenario', () => {
  before(() => {
    // Any context file needs to be created before starting test suite,
    // otherwise a totally legitimate context file will be created automatically
    // by `addContext()`.
    testHelper.createDummyContextFileWrong('');
  });

  after(() => {
    testHelper.deleteDummyContextFile();
  });

  describe('config:context:add', () => {
    testHelper.deleteDummyContextFile();
    testHelper.createDummyContextFileWrong('');
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml'])
      .it(
        'should throw error on zero-sized file saying that context file has wrong format.',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(
            `ContextError: Context file "${CONTEXT_FILE_PATH}" has wrong format.`
          );
          done();
        }
      );
  });

  describe('config:context:add', () => {
    testHelper.deleteDummyContextFile();
    testHelper.createDummyContextFileWrong('{}');
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml'])
      .it(
        'should throw error on file with empty object saying that context file has wrong format.',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(
            `ContextError: Context file "${CONTEXT_FILE_PATH}" has wrong format.`
          );
          done();
        }
      );
  });

  describe('config:context:add', () => {
    testHelper.deleteDummyContextFile();
    testHelper.createDummyContextFileWrong('[]');
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml'])
      .it(
        'should throw error on file with empty array saying that context file has wrong format.',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(
            `ContextError: Context file "${CONTEXT_FILE_PATH}" has wrong format.`
          );
          done();
        }
      );
  });

  // Totally correct (and considered correct by `@oclif/core`) format of the
  // context file
  // `{"current":"home","store":{"home":"homeSpecFile","code":"codeSpecFile"}}`
  // is considered wrong in `@oclif/test`, limiting possibilities of negative
  // scenarios coding.
  describe('config:context:add', () => {
    testHelper.deleteDummyContextFile();
    testHelper.createDummyContextFileWrong(
      '{"current":"home","current2":"test","store":{"home":"homeSpecFile","code":"codeSpecFile"}}'
    );
    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml'])
      .it(
        'should throw error on file with object having three root properties, saying that context file has wrong format.',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(
            `ContextError: Context file "${CONTEXT_FILE_PATH}" has wrong format.`
          );
          done();
        }
      );
  });
});

describe('config:context, negative scenario', () => {
  const writeContextContent = (content: unknown) => {
    fs.writeFileSync(CONTEXT_FILE_PATH, JSON.stringify(content), { encoding: 'utf8' });
  };

  const parseErrorEnvelope = (stdout: string) => {
    const result = JSON.parse(stdout);
    expect(Object.keys(result)).to.have.members(['status', 'message', 'data', 'errors']);
    expect(Object.keys(result)).to.have.length(4);
    return result;
  };

  afterEach(() => {
    process.exitCode = undefined;
  });

  after(() => {
    testHelper.deleteDummyContextFile();
    process.exitCode = undefined;
  });

  describe('config:context:list (missing context file)', () => {
    beforeEach(() => {
      testHelper.deleteDummyContextFile();
    });

    test
      .stderr()
      .stdout()
      .command(['config:context:list'])
      .it(
        'should output info message (to stdout, NOT stderr) about absence of context file.',
        (ctx, done) => {
          expect(ctx.stdout).to.contain('Unable to list contexts. You have no context file configured.');
          expect(ctx.stderr).to.equals('');
          expect(process.exitCode).to.equal(undefined);
          done();
        }
      );

    test
      .stderr()
      .stdout()
      .command(['config:context:list', '--json'])
      .it('should return warning envelope when context file is missing with --json.', (ctx) => {
        const result = parseErrorEnvelope(ctx.stdout);
        expect(result.status).to.equal('warning');
        expect(result.data.contexts).to.deep.equal([]);
        expect(result.data.warnings[0].code).to.equal('CONTEXT_FILE_NOT_FOUND');
        expect(result.errors).to.deep.equal([]);
        expect(ctx.stderr).to.equal('');
        expect(process.exitCode).to.equal(undefined);
      });
  });

  const wrongFormatCases: Array<{ name: string; command: string[] }> = [
    { name: 'config:context:current', command: ['config:context:current'] },
    { name: 'config:context:list', command: ['config:context:list'] },
    { name: 'config:context:edit', command: ['config:context:edit', 'home', './test/specification.yml'] },
    { name: 'config:context:use', command: ['config:context:use', 'home'] },
    { name: 'config:context:remove', command: ['config:context:remove', 'home'] },
  ];

  for (const { name, command } of wrongFormatCases) {
    describe(`${name} (wrong format)`, () => {
      beforeEach(() => {
        testHelper.deleteDummyContextFile();
        testHelper.createDummyContextFileWrong('{}');
      });

      test
        .stderr()
        .stdout()
        .command(command)
        .it(
          'should throw error on file with empty object saying that context file has wrong format.',
          (ctx, done) => {
            expect(ctx.stdout).to.equals('');
            expect(ctx.stderr).to.contain(
              `ContextError: Context file "${CONTEXT_FILE_PATH}" has wrong format.`
            );
            expect(process.exitCode).to.equal(54);
            done();
          }
        );

      test
        .stderr()
        .stdout()
        .command([...command, '--json'])
        .it('should return CONTEXT_FILE_INVALID structured error with --json.', (ctx) => {
          const result = parseErrorEnvelope(ctx.stdout);
          expect(result.status).to.equal('error');
          expect(result.data).to.equal(null);
          expect(result.errors[0].code).to.equal('CONTEXT_FILE_INVALID');
          expect(result.errors[0].message).to.contain(`Context file "${CONTEXT_FILE_PATH}" has wrong format.`);
          expect(ctx.stderr).to.equal('');
          expect(process.exitCode).to.equal(54);
        });
    });
  }

  const missingFileCases: Array<{ name: string; command: string[]; expectedError: string }> = [
    {
      name: 'config:context:add',
      command: ['config:context:add', 'home', './test/specification.yml'],
      expectedError: 'Unable to add context. You have no context file configured.',
    },
    {
      name: 'config:context:current',
      command: ['config:context:current'],
      expectedError: 'Unable to show current context. You have no context file configured.',
    },
    {
      name: 'config:context:edit',
      command: ['config:context:edit', 'home', './test/specification.yml'],
      expectedError: 'Unable to edit context. You have no context file configured.',
    },
    {
      name: 'config:context:use',
      command: ['config:context:use', 'home'],
      expectedError: 'Unable to set the current context. You have no context file configured.',
    },
    {
      name: 'config:context:remove',
      command: ['config:context:remove', 'home'],
      expectedError: 'Unable to remove context. You have no context file configured.',
    },
  ];

  for (const { name, command, expectedError } of missingFileCases) {
    describe(`${name} (missing context file)`, () => {
      beforeEach(() => {
        testHelper.deleteDummyContextFile();
      });

      test
        .stderr()
        .stdout()
        .command(command)
        .it(
          'should fail with missing context file message when context file does not exist.',
          (ctx, done) => {
            expect(ctx.stdout).to.equals('');
            expect(ctx.stderr).to.contain(expectedError);
            expect(process.exitCode).to.equal(53);
            done();
          }
        );

      test
        .stderr()
        .stdout()
        .command([...command, '--json'])
        .it('should return CONTEXT_FILE_NOT_FOUND structured error with --json.', (ctx) => {
          const result = parseErrorEnvelope(ctx.stdout);
          expect(result.status).to.equal('error');
          expect(result.data).to.equal(null);
          expect(result.errors[0].code).to.equal('CONTEXT_FILE_NOT_FOUND');
          expect(result.errors[0].message).to.contain(expectedError);
          expect(ctx.stderr).to.equal('');
          expect(process.exitCode).to.equal(53);
        });
    });
  }

  const emptyFileErrorCases: Array<{ name: string; command: string[] }> = [
    { name: 'config:context:current', command: ['config:context:current'] },
    { name: 'config:context:edit', command: ['config:context:edit', 'home', './test/specification.yml'] },
    { name: 'config:context:use', command: ['config:context:use', 'home'] },
    { name: 'config:context:remove', command: ['config:context:remove', 'home'] },
  ];

  for (const { name, command } of emptyFileErrorCases) {
    describe(`${name} (empty context file)`, () => {
      beforeEach(() => {
        testHelper.deleteDummyContextFile();
        writeContextContent({ store: {} });
      });

      test
        .stderr()
        .stdout()
        .command(command)
        .it('should fail with empty context file error when store is empty.', (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain('Context file');
          expect(ctx.stderr).to.contain('is empty.');
          expect(process.exitCode).to.equal(54);
          done();
        });

      test
        .stderr()
        .stdout()
        .command([...command, '--json'])
        .it('should return CONTEXT_FILE_EMPTY structured error with --json.', (ctx) => {
          const result = parseErrorEnvelope(ctx.stdout);
          expect(result.status).to.equal('error');
          expect(result.data).to.equal(null);
          expect(result.errors[0].code).to.equal('CONTEXT_FILE_EMPTY');
          expect(result.errors[0].message).to.contain('is empty.');
          expect(ctx.stderr).to.equal('');
          expect(process.exitCode).to.equal(54);
        });
    });
  }

  describe('config:context:list (empty context file)', () => {
    beforeEach(() => {
      testHelper.deleteDummyContextFile();
      writeContextContent({ store: {} });
    });

    test
      .stderr()
      .stdout()
      .command(['config:context:list'])
      .it('should output empty context file message to stdout.', (ctx, done) => {
        expect(ctx.stdout).to.contain('Context file');
        expect(ctx.stdout).to.contain('is empty.');
        expect(ctx.stderr).to.equal('');
        expect(process.exitCode).to.equal(undefined);
        done();
      });

    test
      .stderr()
      .stdout()
      .command(['config:context:list', '--json'])
      .it('should return CONTEXT_FILE_EMPTY warning envelope with --json.', (ctx) => {
        const result = parseErrorEnvelope(ctx.stdout);
        expect(result.status).to.equal('warning');
        expect(result.data.contexts).to.deep.equal([]);
        expect(result.data.warnings[0].code).to.equal('CONTEXT_FILE_EMPTY');
        expect(result.errors).to.deep.equal([]);
        expect(ctx.stderr).to.equal('');
        expect(process.exitCode).to.equal(undefined);
      });
  });

  describe('config:context:current (missing current context)', () => {
    beforeEach(() => {
      testHelper.deleteDummyContextFile();
      writeContextContent({ store: { home: './test/fixtures/specification.yml' } });
    });

    test
      .stderr()
      .stdout()
      .command(['config:context:current'])
      .it('should fail when no current context is set.', (ctx, done) => {
        expect(ctx.stdout).to.equals('');
        expect(ctx.stderr).to.contain('No context is set as current.');
        expect(process.exitCode).to.equal(56);
        done();
      });

    test
      .stderr()
      .stdout()
      .command(['config:context:current', '--json'])
      .it('should return CURRENT_CONTEXT_NOT_SET structured error with --json.', (ctx) => {
        const result = parseErrorEnvelope(ctx.stdout);
        expect(result.status).to.equal('error');
        expect(result.data).to.equal(null);
        expect(result.errors[0].code).to.equal('CURRENT_CONTEXT_NOT_SET');
        expect(result.errors[0].message).to.contain('No context is set as current.');
        expect(ctx.stderr).to.equal('');
        expect(process.exitCode).to.equal(56);
      });
  });

  const notFoundCases: Array<{ name: string; command: string[]; contextName: string }> = [
    { name: 'config:context:use', command: ['config:context:use', 'nonexistent'], contextName: 'nonexistent' },
    { name: 'config:context:remove', command: ['config:context:remove', 'nonexistent'], contextName: 'nonexistent' },
  ];

  for (const { name, command, contextName } of notFoundCases) {
    describe(`${name} (context not found)`, () => {
      beforeEach(() => {
        testHelper.deleteDummyContextFile();
        testHelper.createDummyContextFile();
      });

      test
        .stderr()
        .stdout()
        .command(command)
        .it('should fail when target context does not exist.', (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(`ContextError: Context "${contextName}" does not exist.`);
          expect(process.exitCode).to.equal(55);
          done();
        });

      test
        .stderr()
        .stdout()
        .command([...command, '--json'])
        .it('should return CONTEXT_NOT_FOUND structured error with --json.', (ctx) => {
          const result = parseErrorEnvelope(ctx.stdout);
          expect(result.status).to.equal('error');
          expect(result.data).to.equal(null);
          expect(result.errors[0].code).to.equal('CONTEXT_NOT_FOUND');
          expect(result.errors[0].message).to.contain(`Context "${contextName}" does not exist.`);
          expect(ctx.stderr).to.equal('');
          expect(process.exitCode).to.equal(55);
        });
    });
  }

  describe('config:context:add (context already exists)', () => {
    beforeEach(() => {
      testHelper.deleteDummyContextFile();
      testHelper.createDummyContextFile();
    });

    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml'])
      .it('should fail when adding a context name that already exists.', (ctx, done) => {
        expect(ctx.stdout).to.equals('');
        expect(ctx.stderr).to.contain(
          `ContextError: Context with name "home" already exists in context file "${CONTEXT_FILE_PATH}".`
        );
        expect(process.exitCode).to.equal(32);
        done();
      });

    test
      .stderr()
      .stdout()
      .command(['config:context:add', 'home', './test/specification.yml', '--json'])
      .it('should return CONTEXT_ALREADY_EXISTS structured error with --json.', (ctx) => {
        const result = parseErrorEnvelope(ctx.stdout);
        expect(result.status).to.equal('error');
        expect(result.data).to.equal(null);
        expect(result.errors[0].code).to.equal('CONTEXT_ALREADY_EXISTS');
        expect(result.errors[0].message).to.contain(
          `Context with name "home" already exists in context file "${CONTEXT_FILE_PATH}".`
        );
        expect(ctx.stderr).to.equal('');
        expect(process.exitCode).to.equal(32);
      });
  });
});

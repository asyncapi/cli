import path from 'path';
import { readFileSync } from 'fs';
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
  before(() => {
    // editContext reads the file before it can reject a name it does not hold.
    testHelper.createDummyContextFile();
  });

  after(() => {
    testHelper.deleteDummyContextFile();
  });

  describe('config:context:edit', () => {
    test
      .stderr()
      .stdout()
      .command([
        'config:context:edit',
        'typo-nonexistent',
        './test/specification2.yml',
      ])
      .it(
        'should fail when the context does not exist and leave the file unchanged',
        (ctx, done) => {
          expect(ctx.stdout).to.equals('');
          expect(ctx.stderr).to.contain(
            'ContextError: Context "typo-nonexistent" does not exist.'
          );
          const store = JSON.parse(readFileSync(CONTEXT_FILE_PATH, 'utf8'))
            .store;
          expect(store).to.not.have.property('typo-nonexistent');
          done();
        }
      );
  });
});

describe('config:context, negative scenario', () => {
  after(() => {
    testHelper.deleteDummyContextFile();
  });

  describe('config:context:list', () => {
    testHelper.deleteDummyContextFile();
    test
      .stderr()
      .stdout()
      .command(['config:context:list'])
      .it(
        'should output info message (to stdout, NOT stderr) about absence of context file.',
        (ctx, done) => {
          expect(ctx.stdout).to.contain('Unable to list contexts. You have no context file configured.');
          expect(ctx.stderr).to.equals('');
          done();
        }
      );
  });
});

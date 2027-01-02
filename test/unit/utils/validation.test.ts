import { expect } from 'chai';
import { validatePort } from '../../../src/utils/validation';

describe('validatePort', () => {
  it('should accept valid integer ports as numbers or strings', () => {
    expect(validatePort(1)).to.deep.equal({ valid: true, value: 1 });
    expect(validatePort(3000)).to.deep.equal({ valid: true, value: 3000 });
    expect(validatePort('8080')).to.deep.equal({ valid: true, value: 8080 });
    expect(validatePort(' 65535 ')).to.deep.equal({ valid: true, value: 65535 });
  });

  it('should reject missing or empty ports', () => {
    expect(validatePort(undefined)).to.deep.equal({
      valid: false,
      error: 'port is required',
    });
    expect(validatePort('')).to.deep.equal({
      valid: false,
      error: 'port is required',
    });
  });

  it('should reject non-integer or trailing-character ports', () => {
    expect(validatePort('3000abc').valid).to.equal(false);
    expect(validatePort('80.5').valid).to.equal(false);
    expect(validatePort(80.5).valid).to.equal(false);
    expect(validatePort('   ').valid).to.equal(false);
    expect(validatePort(NaN).valid).to.equal(false);
    expect(validatePort(Infinity).valid).to.equal(false);
  });

  it('should reject out-of-range ports', () => {
    expect(validatePort(0).valid).to.equal(false);
    expect(validatePort(-1).valid).to.equal(false);
    expect(validatePort(65536).valid).to.equal(false);
  });
});

// Something the pages know how to explain, such as "not-started" or "wrong-key".
export class Problem extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

// A Writable that keeps what it is handed, which the CLI and UI unit tests
// pass as `stdout` and `stderr` to read the output back.
import * as stream from 'node:stream';

/** A Writable that keeps every byte written to it, as `text()`. */
export const collectingStream = (): { stream: stream.Writable; text: () => string } => {
  let text = '';
  const writable = new stream.Writable({
    write: (chunk, _encoding, callback): void => {
      text += String(chunk);
      callback();
    },
  });
  return { stream: writable, text: () => text };
};

/* Album Quest: turns a WAV (or anything the browser can decode, sent as PCM) into lossless FLAC, off the main thread.
   In:  {sr, ch, bps, pcm: Int32Array (interleaved), frames}
   Out: {progress: 0..1} while working, then {blob} or {error} */
self.FLAC_SCRIPT_LOCATION = 'vendor/';
importScripts('vendor/libflac.min.wasm.js');
const ready = new Promise(res => Flac.isReady() ? res() : Flac.on('ready', res));

self.onmessage = async e => {
  const { sr, ch, bps, pcm, frames } = e.data;
  try {
    await ready;
    const enc = Flac.create_libflac_encoder(sr, ch, bps, 5, frames, false, 0);
    if (!enc) throw new Error('Could not start the FLAC encoder');
    const parts = [];
    const st = Flac.init_encoder_stream(enc, d => parts.push(d.slice ? d.slice() : new Uint8Array(d)));
    if (st !== 0) throw new Error('FLAC encoder failed to start (' + st + ')');
    const step = 4096 * 16;
    for (let o = 0; o < frames; o += step) {
      const k = Math.min(step, frames - o);
      if (!Flac.FLAC__stream_encoder_process_interleaved(enc, pcm.subarray(o * ch, (o + k) * ch), k))
        throw new Error('FLAC encoding failed (state ' + Flac.FLAC__stream_encoder_get_state(enc) + ')');
      if ((o / step) % 8 === 0) self.postMessage({ progress: o / frames });
    }
    Flac.FLAC__stream_encoder_finish(enc);
    Flac.FLAC__stream_encoder_delete(enc);
    self.postMessage({ blob: new Blob(parts, { type: 'audio/flac' }) });
  } catch (err) {
    self.postMessage({ error: String(err && err.message || err) });
  }
};

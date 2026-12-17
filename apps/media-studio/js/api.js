/* ==========================================================================
   SSK Labs — Media Studio Stateless Social Stream Client
   Streams social media tracks from /api/media/fetch-social directly into an
   in-memory browser File so all FFmpeg editing runs 100% client-side.
   ========================================================================== */

(function (global) {
  'use strict';

  function safeDecodeHeader(val, fallback) {
    if (!val) return fallback;
    try {
      return decodeURIComponent(val);
    } catch (_) {
      return val;
    }
  }

  async function openStreamResponse(targetUrl, payload, staticServerMsg) {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (res.status === 501 && staticServerMsg) {
      throw new Error(staticServerMsg);
    }

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body && body.detail) {
          detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail);
        }
      } catch (_) {}
      throw new Error(detail);
    }

    return res;
  }

  async function readResponseBlob(res, contentType, onChunkBytes) {
    if (!res.body) {
      const blob = await res.blob();
      if (onChunkBytes) onChunkBytes(blob.size);
      return blob;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (onChunkBytes) onChunkBytes(received);
    }

    return new Blob(chunks, { type: contentType });
  }

  async function fetchSocialStream(endpointsCfg, params, onProgress, staticServerMsg) {
    const endpoint = SSKPlatform.requireValue(endpointsCfg, 'fetchSocial');
    const targetUrl = SSKPlatform.resolveApiUrl(endpoint);
    const res = await openStreamResponse(
      targetUrl,
      Object.assign({}, params, { stream_part: 'full' }),
      staticServerMsg
    );

    const title = safeDecodeHeader(res.headers.get('X-Media-Title'), 'social_media');
    const platform = safeDecodeHeader(res.headers.get('X-Media-Platform'), 'Web');
    const filename = safeDecodeHeader(res.headers.get('X-Media-Filename'), 'social_media.mp4');
    const contentType = res.headers.get('Content-Type') || 'video/mp4';
    const serverMuxed = res.headers.get('X-Media-Muxed') === '1';
    const needsAudio = res.headers.get('X-Media-Needs-Audio') === '1';
    const vidTotal = Number(res.headers.get('Content-Length')) || 0;

    let vidReceived = 0;
    let audReceived = 0;
    let audTotal = 0;

    const emitProgress = () => {
      if (!onProgress) return;
      const combinedTotal = vidTotal + audTotal;
      if (combinedTotal > 0) {
        const cap = needsAudio ? 0.94 : 0.99;
        onProgress(Math.min(cap, (vidReceived + audReceived) / combinedTotal));
      }
    };

    const videoPromise = readResponseBlob(res, contentType, bytes => {
      vidReceived = bytes;
      emitProgress();
    });

    const audioPromise = needsAudio
      ? (async () => {
          const audRes = await openStreamResponse(
            targetUrl,
            Object.assign({}, params, { stream_part: 'audio' }),
            staticServerMsg
          );
          const audFilename = safeDecodeHeader(audRes.headers.get('X-Media-Filename'), 'audio.m4a');
          const audType = audRes.headers.get('Content-Type') || 'audio/mp4';
          audTotal = Number(audRes.headers.get('Content-Length')) || 0;
          const audBlob = await readResponseBlob(audRes, audType, bytes => {
            audReceived = bytes;
            emitProgress();
          });
          return { blob: audBlob, filename: audFilename };
        })()
      : Promise.resolve(null);

    const [videoBlob, audioPart] = await Promise.all([videoPromise, audioPromise]);

    if (onProgress) onProgress(needsAudio ? 0.95 : 1);
    return {
      file: new File([videoBlob], filename, { type: contentType }),
      audioBlob: audioPart ? audioPart.blob : null,
      audioFilename: audioPart ? audioPart.filename : null,
      serverMuxed,
      title,
      platform,
      filename
    };
  }

  global.SSKMediaApi = {
    fetchSocialStream
  };
})(window);

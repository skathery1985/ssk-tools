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

  async function fetchSocialStream(endpointsCfg, params, onProgress, staticServerMsg) {
    const endpoint = SSKPlatform.requireValue(endpointsCfg, 'fetchSocial');
    const targetUrl = SSKPlatform.resolveApiUrl(endpoint);
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(params)
    });

    if (res.status === 501 && staticServerMsg) {
      throw new Error(staticServerMsg);
    }

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const payload = await res.json();
        if (payload && payload.detail) {
          detail = typeof payload.detail === 'string' ? payload.detail : JSON.stringify(payload.detail);
        }
      } catch (_) {}
      throw new Error(detail);
    }

    const title = safeDecodeHeader(res.headers.get('X-Media-Title'), 'social_media');
    const platform = safeDecodeHeader(res.headers.get('X-Media-Platform'), 'Web');
    const filename = safeDecodeHeader(res.headers.get('X-Media-Filename'), 'social_media.mp4');
    const contentType = res.headers.get('Content-Type') || 'video/mp4';
    const totalBytes = Number(res.headers.get('Content-Length')) || 0;

    if (!res.body) {
      const blob = await res.blob();
      if (onProgress) onProgress(1);
      return {
        file: new File([blob], filename, { type: contentType }),
        title,
        platform,
        filename
      };
    }

    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      if (onProgress && totalBytes > 0) {
        onProgress(Math.min(0.99, received / totalBytes));
      }
    }

    if (onProgress) onProgress(1);
    const blob = new Blob(chunks, { type: contentType });
    return {
      file: new File([blob], filename, { type: contentType }),
      title,
      platform,
      filename
    };
  }

  global.SSKMediaApi = {
    fetchSocialStream
  };
})(window);

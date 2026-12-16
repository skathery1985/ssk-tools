/* ==========================================================================
   SSK Labs — Media Studio Backend API Client
   Supports same-origin (/api/media/*) on Railway/Localhost AND cross-origin
   Railway container backend via config/platform.json "apiBaseUrl" on Vercel.
   ========================================================================== */

(function (global) {
  'use strict';

  function normalizeMediaUrls(payload) {
    if (!payload || typeof payload !== 'object') {
      return payload;
    }
    if (typeof payload.streamUrl === 'string') {
      payload.streamUrl = SSKPlatform.resolveApiUrl(payload.streamUrl);
    }
    if (typeof payload.downloadUrl === 'string') {
      payload.downloadUrl = SSKPlatform.resolveApiUrl(payload.downloadUrl);
    }
    if (typeof payload.previewUrl === 'string') {
      payload.previewUrl = SSKPlatform.resolveApiUrl(payload.previewUrl);
    }
    return payload;
  }

  async function postJson(endpoint, bodyObj, staticServerMsg) {
    const targetUrl = SSKPlatform.resolveApiUrl(endpoint);
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(bodyObj)
    });

    if (res.status === 501 && staticServerMsg) {
      throw new Error(staticServerMsg);
    }

    let payload = null;
    try {
      payload = await res.json();
    } catch (_) {
      throw new Error(`Server returned invalid response (HTTP ${res.status})`);
    }

    if (!res.ok) {
      const detail = payload && payload.detail
        ? (typeof payload.detail === 'string' ? payload.detail : JSON.stringify(payload.detail))
        : `HTTP ${res.status}`;
      throw new Error(detail);
    }

    return normalizeMediaUrls(payload);
  }

  function uploadFileWithProgress(endpoint, file, onProgress, extraFields) {
    const targetUrl = SSKPlatform.resolveApiUrl(endpoint);
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', targetUrl, true);
      xhr.setRequestHeader('Accept', 'application/json');

      xhr.upload.onprogress = e => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.min(1, e.loaded / e.total));
        }
      };

      xhr.onload = () => {
        let payload = null;
        try {
          payload = JSON.parse(xhr.responseText);
        } catch (_) {
          reject(new Error(`Invalid server response (HTTP ${xhr.status})`));
          return;
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(normalizeMediaUrls(payload));
        } else {
          const detail = payload && payload.detail ? String(payload.detail) : `HTTP ${xhr.status}`;
          reject(new Error(detail));
        }
      };

      xhr.onerror = () => reject(new Error('Network error while uploading media file.'));

      const form = new FormData();
      if (extraFields) {
        Object.entries(extraFields).forEach(([k, v]) => form.append(k, v));
      }
      form.append('file', file, file.name || 'asset.png');
      xhr.send(form);
    });
  }

  global.SSKMediaApi = {
    acquireSocialUrl(endpointsCfg, params, staticServerMsg) {
      return postJson(SSKPlatform.requireValue(endpointsCfg, 'acquireUrl'), params, staticServerMsg);
    },
    uploadLocalFile(endpointsCfg, file, onProgress) {
      return uploadFileWithProgress(SSKPlatform.requireValue(endpointsCfg, 'upload'), file, onProgress);
    },
    uploadJobAsset(endpointsCfg, jobId, role, blobOrFile, filename) {
      const base = SSKPlatform.requireValue(endpointsCfg, 'uploadAsset').replace(/\/+$/, '');
      const fileObj = blobOrFile instanceof File
        ? blobOrFile
        : new File([blobOrFile], filename || `${role}.png`, { type: blobOrFile.type || 'image/png' });
      return uploadFileWithProgress(`${base}/${jobId}`, fileObj, null, { role });
    },
    processMedia(endpointsCfg, params, staticServerMsg) {
      return postJson(SSKPlatform.requireValue(endpointsCfg, 'process'), params, staticServerMsg);
    }
  };
})(window);

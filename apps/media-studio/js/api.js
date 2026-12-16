/* ==========================================================================
   SSK Labs — Media Studio Same-Origin Backend API Client
   Talks directly to /api/media/* (yt-dlp + native FFmpeg).
   ========================================================================== */

(function (global) {
  'use strict';

  async function postJson(endpoint, bodyObj, staticServerMsg) {
    const res = await fetch(endpoint, {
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

    return payload;
  }

  function uploadFileWithProgress(endpoint, file, onProgress, extraFields) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', endpoint, true);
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
          resolve(payload);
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

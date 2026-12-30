export const WRITE_BUSY_EVENT = 'cyberaries_write_busy';

const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const EXCLUDED_PATHS = ['/auth/login'];

let activeWrites = 0;
const inFlightKeys = new Set();
const activeLabels = [];

const resolveActionLabel = (method, url = '') => {
  const path = String(url).toLowerCase();
  if (path.includes('/controls/upload-excel')) return 'Uploading framework Excel…';
  if (path.includes('/api/reports/generate')) return 'Compiling report draft…';
  if (path.includes('/api/reports/') && path.includes('/status')) return 'Updating report release status…';
  if (path.includes('/api/reports/') && method === 'delete') return 'Deleting report…';
  if (path.includes('/evaluate')) return 'Saving control evaluation…';
  if (path.includes('/ai-synthesize')) return 'Generating AI observation…';
  if (path.includes('/evidence-files/presign')) return 'Preparing evidence upload…';
  if (path.includes('/evidence-files/confirm')) return 'Finalizing evidence upload…';
  if (path.includes('/evidence-files/')) return 'Updating evidence…';
  if (path.includes('/audit-control/')) return 'Updating audit control…';
  if (path.includes('/audit-framework/')) return 'Updating audit framework…';
  if (path.includes('/company/')) return 'Updating company record…';
  if (path.includes('/user/')) return 'Updating user account…';
  if (path.includes('/change-password')) return 'Updating password…';
  return 'Saving changes…';
};

const emitBusyState = () => {
  if (typeof window === 'undefined') return;
  const label = activeLabels[activeLabels.length - 1] || 'Saving changes…';
  window.dispatchEvent(
    new CustomEvent(WRITE_BUSY_EVENT, {
      detail: {
        busy: activeWrites > 0,
        count: activeWrites,
        label,
      },
    })
  );
};

const beginWrite = (label, key = null) => {
  if (key) inFlightKeys.add(key);
  activeWrites += 1;
  activeLabels.push(label);
  emitBusyState();
  return { label, key };
};

const endWrite = (token) => {
  if (!token) return;
  if (token.key) inFlightKeys.delete(token.key);
  const idx = activeLabels.lastIndexOf(token.label);
  if (idx !== -1) activeLabels.splice(idx, 1);
  activeWrites = Math.max(0, activeWrites - 1);
  emitBusyState();
};

export const runTrackedWrite = async (label, fn) => {
  const token = beginWrite(label);
  try {
    return await fn();
  } finally {
    endWrite(token);
  }
};

export const attachWriteGuard = (axiosInstance) => {
  if (!axiosInstance.defaults.timeout) {
    axiosInstance.defaults.timeout = 45000;
  }

  axiosInstance.interceptors.request.use(
    (config) => {
      const method = String(config.method || 'get').toLowerCase();
      const url = String(config.url || '');
      const isExcluded = EXCLUDED_PATHS.some((p) => url.includes(p));

      if (!WRITE_METHODS.has(method) || isExcluded) {
        return config;
      }

      const key = `${method.toUpperCase()}:${url}`;
      if (inFlightKeys.has(key)) {
        const dupError = new Error('An update for this item is already in progress. Please wait.');
        dupError.isDuplicateWrite = true;
        dupError.code = 'DUPLICATE_WRITE_BLOCKED';
        return Promise.reject(dupError);
      }

      const label = config.writeLabel || resolveActionLabel(method, url);
      config.__writeGuardToken = beginWrite(label, key);
      return config;
    },
    (error) => Promise.reject(error)
  );

  axiosInstance.interceptors.response.use(
    (response) => {
      if (response?.config?.__writeGuardToken) {
        endWrite(response.config.__writeGuardToken);
        delete response.config.__writeGuardToken;
      }
      return response;
    },
    (error) => {
      if (error?.config?.__writeGuardToken) {
        endWrite(error.config.__writeGuardToken);
        delete error.config.__writeGuardToken;
      }
      return Promise.reject(error);
    }
  );
};

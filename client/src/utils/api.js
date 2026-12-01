// const API_BASE = '/api';

// export function getToken() {
//   return localStorage.getItem('kora_token') || '';
// }

// export function setToken(token) {
//   if (token) {
//     localStorage.setItem('kora_token', token);
//   } else {
//     localStorage.removeItem('kora_token');
//   }
// }

// export async function apiFetch(path, options = {}) {
//   const token = getToken();
//   const isFormData = options.body instanceof FormData;

//   const headers = {
//     ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
//     ...(token ? { Authorization: `Bearer ${token}` } : {}),
//     ...(options.headers || {}),
//   };

//   const res = await fetch(`${API_BASE}${path}`, {
//     ...options,
//     headers,
//   });

//   const text = await res.text();
//   let data = {};
//   try {
//     data = text ? JSON.parse(text) : {};
//   } catch {
//     data = { error: text || 'Unexpected server response' };
//   }

//   if (!res.ok) {
//     const err = new Error(data.error || `Request failed (${res.status})`);
//     err.status = res.status;
//     throw err;
//   }

//   return data;
// }


const RAW_API_URL = import.meta.env.VITE_API_URL || 'https://kora-ai-fmq2.onrender.com';
const CLEAN_API_URL = RAW_API_URL.replace(/\/+$/, '');
const API_BASE = CLEAN_API_URL
  ? (CLEAN_API_URL.endsWith('/api') ? CLEAN_API_URL : `${CLEAN_API_URL}/api`)
  : '/api';

export function getToken() {
  return localStorage.getItem('kora_token') || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('kora_token', token);
  } else {
    localStorage.removeItem('kora_token');
  }
}

export async function apiFetch(path, options = {}) {
  const token = getToken();
  const isFormData = options.body instanceof FormData;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${normalizedPath}`, {
    ...options,
    headers,
  });

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }

  return data;
}
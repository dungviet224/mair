const defaultBase =
  typeof window !== 'undefined'
    ? window.location.origin
    : 'http://localhost:26209';

const API_BASE_URL = import.meta.env.VITE_API_URL || defaultBase;

const normalizeBase = (base) => base.replace(/\/$/, '');

export const apiUrl = (path) => {
  if (!path.startsWith('/')) return path;
  return `${normalizeBase(API_BASE_URL)}${path}`;
};

export const apiFetch = (path, options) => fetch(apiUrl(path), options);

export { API_BASE_URL };

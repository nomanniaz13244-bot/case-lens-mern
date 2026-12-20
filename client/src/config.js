import axios from 'axios';

export const API_URL =
  import.meta.env.VITE_API_URL || 'https://case-lens-mern-production.up.railway.app';
export const isCancel = axios.isCancel;

const api = axios.create({
  baseURL: API_URL,
});

export default api;

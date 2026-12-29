import { ADMIN_EMAILS } from "@/config/admin";

// Every admin gets Dev Tools, plus the testers listed here
export const AUTHORIZED_EMAILS = [
  ...ADMIN_EMAILS,
  'anurag50434411@gmail.com',
  'priyanshu.sharmaiia@gmail.com',
  '24_nikhil.bhor@ges-coengg.org',
  'lakshayatwork06@gmail.com'
];

export const isLocalhost = typeof window !== 'undefined' && (
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1'
);

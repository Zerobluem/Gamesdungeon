import { HttpInterceptorFn } from '@angular/common/http';

function readCookie(name: string): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.slice(name.length + 1)) : null;
}

/**
 * Sends the HttpOnly session cookie with API requests and mirrors the
 * readable CSRF cookie into the X-CSRF-Token header (double-submit pattern).
 */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api')) {
    return next(req);
  }

  const csrf = readCookie('gv_csrf');
  let cloned = req.clone({ withCredentials: true });
  if (csrf) {
    cloned = cloned.clone({ setHeaders: { 'X-CSRF-Token': csrf } });
  }
  return next(cloned);
};

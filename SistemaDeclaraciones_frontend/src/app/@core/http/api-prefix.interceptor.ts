import { Injectable } from '@angular/core';
import { HttpEvent, HttpInterceptor, HttpHandler, HttpRequest } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '@env/environment';

/**
 * Prefixes all requests not starting with `http[s]` with `environment.serverUrl`.
 */
@Injectable({
  providedIn: 'root',
})
export class ApiPrefixInterceptor implements HttpInterceptor {
  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    const requestUrl = request.url;
    const serverUrl = environment.serverUrl.replace(/\/+$/, '');
    const isAbsoluteRequest = /^(http|https):/i.test(requestUrl);
    const hasRelativeApiPrefix =
      !/^(http|https):/i.test(environment.serverUrl) &&
      (requestUrl === serverUrl || requestUrl.startsWith(`${serverUrl}/`));

    if (!isAbsoluteRequest && !hasRelativeApiPrefix) {
      const normalizedRequestUrl = requestUrl.startsWith('/') ? requestUrl : `/${requestUrl}`;
      request = request.clone({ url: `${serverUrl}${normalizedRequestUrl}` });
    }

    return next.handle(request);
  }
}

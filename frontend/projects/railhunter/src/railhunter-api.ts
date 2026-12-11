import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Payload returned by the RailHunter backend liveness endpoint. */
export interface PingResponse {
  readonly userId: string;
  readonly version: string;
}

/** Typed client for the RailHunter backend under the hub's same-origin API prefix. */
@Injectable({ providedIn: 'root' })
export class RailhunterApi {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/apps/railhunter';

  /** Calls `GET /api/apps/railhunter/ping`. */
  ping(): Observable<PingResponse> {
    return this.http.get<PingResponse>(`${this.baseUrl}/ping`);
  }
}

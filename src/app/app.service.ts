import { Injectable } from "@angular/core";

import "rxjs/add/operator/map";

const baseUrl = window.location.origin;
// const baseUrl = "http://localhost:8888";

@Injectable()
export class AppService {
  public static _wpBase = `${baseUrl}/wp-json/`;
}

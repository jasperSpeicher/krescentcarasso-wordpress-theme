import { Injectable } from "@angular/core";

import "rxjs/add/operator/map";

const baseUrl = "http://krescentcarasso.com";

@Injectable()
export class AppService {
  public static _wpBase = `${baseUrl}/wp-json/`;
}

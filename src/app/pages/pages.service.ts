import { Injectable } from "@angular/core";
import { Http, Response } from "@angular/http";
import { Observable } from "rxjs/Observable";
import "rxjs/add/operator/map";
import "rxjs/add/observable/forkJoin";
import "rxjs/add/observable/of";

import { Page } from "./page";
import { AppService } from "../app.service";

@Injectable()
export class PagesService {
  private _wpBase = AppService._wpBase;
  private pages = null;
  private pagesRequest = null;

  constructor(private http: Http) {
    this.pagesRequest = this.getPages();
    this.pagesRequest.subscribe((res) => (this.pages = res));
  }

  getPages(): Observable<Page[]> {
    return (
      (this.pages && Observable.of(this.pages)) ||
      this.pagesRequest ||
      this.http
        .get(this._wpBase + "wp/v2/pages", { params: { per_page: 100 } })
        .map((res: Response) =>
          JSON.parse(res.text().replace(/http:\/\//g, "https://"))
        )
    );
  }

  getPage(slug): Observable<Page> {
    return ((this.pages && Observable.of(this.pages)) || this.pagesRequest).map(
      (pages) => pages.filter((p) => p.slug === slug)
    );
  }

  getAllImagesInAllPages(): Observable<
    [
      {
        ID: number;
        alt: string;
        author: string;
        caption: string;
        date: string;
        description: string;
        filename: string;
        height: number;
        icon: string;
        id: number;
        mime_type: string;
        modified: string;
        name: string;
        title: string;
        type: "image";
        url: string;
        width: number;
        sizes: {
          thumbnail: string;
          "thumbnail-width": number;
          "thumbnail-height": number;
          medium: string;
          "medium-width": number;
          "medium-height": number;
          medium_large: string;
          "medium_large-width": number;
          "medium_large-height": number;
          large: string;
          "large-width": number;
          "large-height": number;
        };
      }
    ]
  > {
    return ((this.pages && Observable.of(this.pages)) || this.pagesRequest).map(
      (pages) =>
        pages.flatMap((p) =>
          p.acf.collection
            ? p.acf.collection
                .filter((c) => c.image || (c.image_one && c.image_two))
                .flatMap((c) => {
                  return c.image ? [c.image] : [c.image_one, c.image_two];
                })
            : []
        )
    );
  }

  submitContactForm(formData: FormData, formId): Promise<any> {
    return this.http
      .post(
        this._wpBase + `contact-form-7/v1/contact-forms/${formId}/feedback`,
        formData
      )
      .map((res: Response) =>
        JSON.parse(res.text().replace(/http:\/\//g, "https://"))
      )
      .toPromise();
  }
}
